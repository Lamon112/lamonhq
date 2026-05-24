/**
 * GET /api/owner-radar/contacted — "Javljeni vlasnici".
 *
 * Every clinic we've actually reached out to (outreach_status sent/replied/
 * booked/lost), across ALL batches, newest-contacted first. Powers the
 * second tab in OwnerRadarPanel so sent prospects live separately from the
 * active daily radar.
 */

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { OwnerRadarClinic } from "@/lib/agentOwnerRadar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTACTED = ["sent", "replied", "booked", "lost"];

export async function GET() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { data: rows, error } = await supabase
    .from("owner_radar_clinics")
    .select("*")
    .in("outreach_status", CONTACTED)
    .order("outreach_sent_at", { ascending: false, nullsFirst: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    clinics: (rows ?? []) as OwnerRadarClinic[],
  });
}
