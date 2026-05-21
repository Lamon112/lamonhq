/**
 * POST /api/owner-radar/resolve-ig — resolve owner PERSONAL IG handles
 * for clinics that don't have one yet.
 *
 * Runs the IG-native search (topsearch + web_profile_info + bio-match
 * scoring) from `src/lib/scrapers/instagramSearch.ts` against each
 * clinic missing a personal handle, then writes confirmed/likely matches
 * back to owner_radar_clinics.
 *
 * ── Auth + IG session ───────────────────────────────────────────────
 * Two-layer auth:
 *   1. x-backfill-secret  — same admin gate as other Owner Radar /api
 *      routes (prevents random calls).
 *   2. IG session — supplied EITHER via the `x-ig-session` request header
 *      (ephemeral, never stored — Leonardo pastes his sessionid cookie
 *      string when triggering) OR via IG_SESSION_COOKIE env (persistent,
 *      RISKY — see instagramSearch.ts header).
 *
 * Account-safety note: server-side IG calls come from a Vercel datacenter
 * IP. IG may rate-limit (429) or block (401). On either, we stop and
 * mark remaining clinics flagged for manual browser-assisted resolution
 * rather than hammering and risking the account.
 *
 * Body: { limit?: number = 10, dryRun?: boolean = false }
 */

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  findOwnerPersonalIg,
  serverIgFetcher,
  IgAuthError,
  type IgFetcher,
} from "@/lib/scrapers/instagramSearch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function sb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

interface ClinicRow {
  id: string;
  clinic_name: string;
  owner_name: string | null;
  city: string | null;
  ig_handle_personal: string | null;
  outreach_status: string;
  marketing_signals: { clinic_ig_handle?: string } | null;
  flagged_fields: string[] | null;
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const HARD_DEADLINE_MS = 50_000;

  // 1. Admin gate
  const secret = process.env.BACKFILL_SECRET;
  const provided = req.headers.get("x-backfill-secret");
  if (!secret || provided !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  // 2. IG session — header (ephemeral) wins over env (persistent)
  const headerCookie = req.headers.get("x-ig-session") ?? undefined;
  let fetcher: IgFetcher;
  try {
    fetcher = serverIgFetcher(headerCookie);
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error:
          e instanceof Error
            ? e.message
            : "IG session missing — pass x-ig-session header or set IG_SESSION_COOKIE",
      },
      { status: 400 },
    );
  }

  let body: { limit?: number; dryRun?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }
  const limit = Math.max(1, Math.min(25, body.limit ?? 10));
  const dryRun = Boolean(body.dryRun ?? false);

  const supabase = sb();

  // 3. Candidates: live clinics with no personal IG yet
  const { data: rows, error } = await supabase
    .from("owner_radar_clinics")
    .select(
      "id, clinic_name, owner_name, city, ig_handle_personal, outreach_status, marketing_signals, flagged_fields",
    )
    .is("ig_handle_personal", null)
    .neq("outreach_status", "do_not_contact")
    .not("owner_name", "is", null)
    .limit(limit);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const summary = {
    candidates: rows?.length ?? 0,
    resolved: 0,
    likely: 0,
    notFound: 0,
    blocked: false,
    results: [] as Array<{
      clinic: string;
      handle: string | null;
      confidence: string;
      reasons: string[];
    }>,
    dryRun,
  };

  for (const row of (rows ?? []) as ClinicRow[]) {
    if (Date.now() - startTime > HARD_DEADLINE_MS) {
      summary.results.push({
        clinic: "(stopped)",
        handle: null,
        confidence: "deadline",
        reasons: ["50s deadline"],
      });
      break;
    }

    try {
      const match = await findOwnerPersonalIg(
        {
          ownerName: row.owner_name!,
          clinicHandle: row.marketing_signals?.clinic_ig_handle ?? null,
          city: row.city,
          extraQuery: "stomatolog",
        },
        fetcher,
        { maxCandidates: 6, delayMs: 1500 },
      );

      if (!match || match.confidence === "none") {
        summary.notFound++;
        summary.results.push({
          clinic: row.clinic_name,
          handle: null,
          confidence: "none",
          reasons: match?.reasons ?? ["no candidate scored"],
        });
        // flag for manual
        if (!dryRun) {
          await supabase
            .from("owner_radar_clinics")
            .update({
              flagged_fields: Array.from(
                new Set([
                  ...(row.flagged_fields ?? []),
                  "personal_ig_manual_needed",
                ]),
              ),
            })
            .eq("id", row.id);
        }
        continue;
      }

      const verified = match.confidence === "confirmed";
      if (verified) summary.resolved++;
      else summary.likely++;

      summary.results.push({
        clinic: row.clinic_name,
        handle: match.username,
        confidence: match.confidence,
        reasons: match.reasons,
      });

      if (!dryRun) {
        await supabase
          .from("owner_radar_clinics")
          .update({
            ig_handle_personal: match.username,
            ig_handle_verified: verified,
            ig_followers: match.profile.followers,
            ig_activity: "active",
            preferred_channel: "ig_dm",
            recommended_channel: "ig_dm",
            flagged_fields: (row.flagged_fields ?? []).filter(
              (f) =>
                f !== "ig_handle_personal_needs_ig_native_search" &&
                f !== "personal_ig_unknown_common_name" &&
                f !== "personal_ig_manual_needed",
            ),
          })
          .eq("id", row.id);
      }
    } catch (e) {
      // IG block → stop, leave the rest for manual
      if (e instanceof IgAuthError && (e.status === 401 || e.status === 429)) {
        summary.blocked = true;
        summary.results.push({
          clinic: row.clinic_name,
          handle: null,
          confidence: "blocked",
          reasons: [`IG ${e.status} — datacenter IP blocked; switch to browser-assisted`],
        });
        break;
      }
      summary.results.push({
        clinic: row.clinic_name,
        handle: null,
        confidence: "error",
        reasons: [e instanceof Error ? e.message : "unknown"],
      });
    }
  }

  return NextResponse.json({
    ok: true,
    summary,
    elapsedMs: Date.now() - startTime,
  });
}
