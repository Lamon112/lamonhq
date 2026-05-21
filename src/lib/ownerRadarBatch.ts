/**
 * Owner Radar daily batch runner — shared by the 06:00 Inngest cron and
 * the manual POST /api/owner-radar/run-batch admin endpoint.
 *
 * Composition (Leonardo Q2: hybrid): 5 NEW discovered clinics + up to 5
 * ROTATED unworked clinics (enriched earlier, never sent, not surfaced
 * in the last 7 days). Q5: start at 5/day total — `newTarget` defaults
 * to 5, `rotatedTarget` to 0; bump later once validated.
 *
 * Personal IG is NOT resolved here (browser-assisted, see
 * instagramSearch.ts). New clinics land with ig_handle_personal null +
 * flagged; the resolve-ig step (or manual) fills them.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  discoverClinics,
  enrichClinic,
  type DiscoveredClinic,
} from "@/lib/ownerRadarEnrich";
import type { OwnerRadarClinic } from "@/lib/agentOwnerRadar";
import { pushTelegramNotification } from "@/app/actions/telegram";
import { pushInsightToNotion } from "@/lib/notion";

export interface BatchRunOptions {
  newTarget?: number; // new clinics to discover + enrich (default 5)
  rotatedTarget?: number; // rotated unworked to re-surface (default 0)
  dryRun?: boolean;
  /** skip Notion + Jarvis (for tests) */
  silent?: boolean;
}

export interface BatchRunResult {
  ok: boolean;
  batchDate: string;
  discovered: number;
  enriched: number;
  rotated: number;
  failed: number;
  totalCostEur: number;
  clinicIds: string[];
  errors: string[];
  dryRun: boolean;
}

const HARD_DEADLINE_MS = 50_000;

export async function runDailyBatch(
  supabase: SupabaseClient,
  opts: BatchRunOptions = {},
): Promise<BatchRunResult> {
  const startTime = Date.now();
  const newTarget = Math.max(0, Math.min(10, opts.newTarget ?? 5));
  const rotatedTarget = Math.max(0, Math.min(10, opts.rotatedTarget ?? 0));
  const dryRun = Boolean(opts.dryRun);
  const today = new Date().toISOString().slice(0, 10);

  const result: BatchRunResult = {
    ok: true,
    batchDate: today,
    discovered: 0,
    enriched: 0,
    rotated: 0,
    failed: 0,
    totalCostEur: 0,
    clinicIds: [],
    errors: [],
    dryRun,
  };

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const placesApiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!anthropicKey) {
    result.ok = false;
    result.errors.push("ANTHROPIC_API_KEY missing");
    return result;
  }

  // ── 1. Load existing names/domains for dedup ─────────────────────
  const { data: existing } = await supabase
    .from("owner_radar_clinics")
    .select("clinic_name, website");
  const existingNames = new Set(
    (existing ?? []).map((r) => (r.clinic_name as string).toLowerCase()),
  );
  const existingDomains = new Set(
    (existing ?? [])
      .map((r) => normalizeDomain(r.website as string | null))
      .filter(Boolean),
  );

  // ── 2. Discover new clinics ──────────────────────────────────────
  let discovered: DiscoveredClinic[] = [];
  if (newTarget > 0 && placesApiKey) {
    try {
      discovered = await discoverClinics({
        placesApiKey,
        existingNames,
        existingDomains,
        limit: newTarget,
      });
      result.discovered = discovered.length;
    } catch (e) {
      result.errors.push(
        `discovery: ${e instanceof Error ? e.message : "unknown"}`,
      );
    }
  } else if (newTarget > 0) {
    result.errors.push("GOOGLE_PLACES_API_KEY missing — skipping discovery");
  }

  const batchClinicIds: string[] = [];

  // ── 3. Insert + enrich each discovered clinic ────────────────────
  for (const d of discovered) {
    if (Date.now() - startTime > HARD_DEADLINE_MS) {
      result.errors.push("deadline hit during discovery enrich");
      break;
    }
    try {
      // Insert seed row first (so we have an id + the Places facts)
      const seed: Partial<OwnerRadarClinic> = {
        clinic_name: d.clinic_name,
        city: d.city,
        geo_priority: d.geo_priority,
        website: d.website,
        address: d.address,
        mobile_phone: d.mobile_phone,
        vertical: "dental",
        enrichment_status: "enriching",
        premium_signals: d.google_rating
          ? { google_rating: d.google_rating, review_count: d.review_count ?? undefined }
          : {},
        flagged_fields: [
          "owner_name",
          "ig_handle_personal_needs_ig_native_search",
          "oib",
        ],
        source_urls: d.places_id
          ? [`https://www.google.com/maps/place/?q=place_id:${d.places_id}`]
          : [],
      };

      if (dryRun) {
        result.enriched++;
        continue;
      }

      const { data: inserted, error: insErr } = await supabase
        .from("owner_radar_clinics")
        .insert(seed)
        .select("*")
        .single();
      if (insErr || !inserted) {
        result.failed++;
        result.errors.push(`insert ${d.clinic_name}: ${insErr?.message}`);
        continue;
      }

      const { patch, aiCostEur } = await enrichClinic(
        inserted as OwnerRadarClinic,
        { anthropicKey, placesApiKey },
      );
      result.totalCostEur += aiCostEur;

      await supabase
        .from("owner_radar_clinics")
        .update({
          ...patch,
          ai_cost_eur: aiCostEur,
          last_surfaced_at: new Date().toISOString(),
          surfaced_count: 1,
          outreach_status: "drafted",
        })
        .eq("id", inserted.id);

      batchClinicIds.push(inserted.id as string);
      result.enriched++;
    } catch (e) {
      result.failed++;
      result.errors.push(
        `enrich ${d.clinic_name}: ${e instanceof Error ? e.message : "unknown"}`,
      );
    }
  }

  // ── 4. Rotated unworked clinics ──────────────────────────────────
  if (rotatedTarget > 0 && !dryRun) {
    const sevenDaysAgo = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const { data: rotatable } = await supabase
      .from("owner_radar_clinics")
      .select("id")
      .eq("enrichment_status", "enriched")
      .in("outreach_status", ["none", "drafted"])
      .or(`last_surfaced_at.is.null,last_surfaced_at.lt.${sevenDaysAgo}`)
      .order("composite_score", { ascending: false, nullsFirst: false })
      .limit(rotatedTarget);

    for (const r of rotatable ?? []) {
      batchClinicIds.push(r.id as string);
      result.rotated++;
      await supabase
        .from("owner_radar_clinics")
        .update({ last_surfaced_at: new Date().toISOString() })
        .eq("id", r.id as string);
    }
  }

  result.clinicIds = batchClinicIds;

  // ── 5. Upsert today's batch row ──────────────────────────────────
  if (!dryRun && batchClinicIds.length > 0) {
    await supabase.from("owner_radar_batches").upsert(
      {
        batch_date: today,
        clinic_ids: batchClinicIds,
        new_count: result.enriched,
        rotated_count: result.rotated,
        primary_city: discovered[0]?.city ?? null,
        total_ai_cost_eur: result.totalCostEur,
        status: "delivered",
      },
      { onConflict: "batch_date" },
    );
  }

  // ── 6. Notion + Jarvis ───────────────────────────────────────────
  if (!opts.silent && !dryRun && batchClinicIds.length > 0) {
    await pushBatchNotifications(supabase, result);
  }

  return result;
}

async function pushBatchNotifications(
  supabase: SupabaseClient,
  result: BatchRunResult,
): Promise<void> {
  // Load the surfaced clinics for the summary
  const { data: clinics } = await supabase
    .from("owner_radar_clinics")
    .select("clinic_name, city, owner_name, composite_score, ig_handle_personal, recommended_package")
    .in("id", result.clinicIds)
    .order("composite_score", { ascending: false, nullsFirst: false });

  const lines = (clinics ?? [])
    .map(
      (c, i) =>
        `${i + 1}. ${c.composite_score ?? "?"} · ${c.clinic_name} (${c.city ?? "?"}) — ${c.owner_name ?? "vlasnik ZA PROVJERU"}`,
    )
    .join("\n");

  // Jarvis push
  void pushTelegramNotification(
    "followups",
    `🛰 *Owner Radar batch — ${result.batchDate}*\n\n${result.enriched} novih + ${result.rotated} rotated · €${result.totalCostEur.toFixed(2)}\n\n${lines}\n\n👉 Otvori HQ → Intelligence Bay → Owner Radar\n${result.errors.length > 0 ? `\n⚠ ${result.errors.length} greška` : ""}\n\n— Jarvis`,
  );

  // Notion sync
  const notionToken = process.env.NOTION_API_KEY;
  if (notionToken && clinics && clinics.length > 0) {
    const md =
      `# Owner Radar Batch — ${result.batchDate}\n\n` +
      `${result.enriched} novih + ${result.rotated} rotated · ukupni AI trošak €${result.totalCostEur.toFixed(2)}\n\n` +
      clinics
        .map(
          (c) =>
            `## ${c.composite_score ?? "?"} · ${c.clinic_name}\n- Grad: ${c.city ?? "?"}\n- Vlasnik: ${c.owner_name ?? "ZA PROVJERU"}\n- Osobni IG: ${c.ig_handle_personal ?? "ZA PROVJERU"}\n- Paket: ${c.recommended_package ?? "?"}`,
        )
        .join("\n\n");

    try {
      await pushInsightToNotion(notionToken, {
        room: "owner_radar",
        actionType: "daily_batch",
        title: `Owner Radar Batch — ${result.batchDate}`,
        summary: `${result.enriched} novih + ${result.rotated} rotated klinika za IG DM outreach`,
        resultMd: md,
        tags: ["owner-radar", "batch", "dental"],
        sources: [],
        costEur: result.totalCostEur,
        durationSec: 0,
        searchCalls: result.discovered,
      });
    } catch {
      // non-fatal
    }
  }
}

function normalizeDomain(url: string | null): string {
  if (!url) return "";
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
}
