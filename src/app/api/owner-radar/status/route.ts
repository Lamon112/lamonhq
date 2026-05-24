/**
 * POST /api/owner-radar/status — update a clinic's outreach_status.
 *
 * Body: { clinicId: string, outreach_status: OutreachStatus }
 *
 * Drives the "poslano → Javljeni vlasnici" flow: Leonardo marks a card
 * as sent (or replied/booked/lost) and it moves out of the active radar
 * into the contacted view. Setting status to 'sent' stamps outreach_sent_at
 * (first time only) so the contacted list can sort by recency.
 *
 * Auth: standard Supabase session (room gated by middleware) + RLS.
 */

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = new Set([
  "none",
  "drafted",
  "sent",
  "replied",
  "booked",
  "lost",
  "do_not_contact",
]);

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: { clinicId?: string; outreach_status?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 });
  }

  const clinicId = body.clinicId?.trim();
  const status = body.outreach_status?.trim();
  if (!clinicId || !status || !ALLOWED.has(status)) {
    return NextResponse.json(
      { ok: false, error: "clinicId and valid outreach_status required" },
      { status: 400 },
    );
  }

  // Read current row so we only stamp outreach_sent_at the first time.
  const { data: current } = await supabase
    .from("owner_radar_clinics")
    .select("id, outreach_sent_at")
    .eq("id", clinicId)
    .maybeSingle();
  if (!current) {
    return NextResponse.json({ ok: false, error: "clinic not found" }, { status: 404 });
  }

  const update: Record<string, unknown> = { outreach_status: status };
  if (status === "sent" && !current.outreach_sent_at) {
    update.outreach_sent_at = new Date().toISOString();
  }

  const { data: row, error } = await supabase
    .from("owner_radar_clinics")
    .update(update)
    .eq("id", clinicId)
    .select("id, outreach_status, outreach_sent_at")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, clinic: row });
}
