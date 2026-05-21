/**
 * POST /api/owner-radar/run-batch — manually trigger a daily Owner Radar
 * batch (discovery + enrichment + scoring + DM draft + Notion/Jarvis).
 *
 * Same logic the 06:00 Inngest cron runs, exposed for on-demand testing.
 *
 * Auth: x-backfill-secret header.
 * Body: { newTarget?: number=5, rotatedTarget?: number=0, dryRun?: boolean }
 */

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { runDailyBatch } from "@/lib/ownerRadarBatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const secret = process.env.BACKFILL_SECRET;
  const provided = req.headers.get("x-backfill-secret");
  if (!secret || provided !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: { newTarget?: number; rotatedTarget?: number; dryRun?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const result = await runDailyBatch(supabase, {
    newTarget: body.newTarget ?? 5,
    rotatedTarget: body.rotatedTarget ?? 0,
    dryRun: Boolean(body.dryRun),
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
