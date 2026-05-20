/**
 * GET /api/owner-radar/batches — list recent Owner Radar batches.
 *
 * Returns the 30 most recent batches with summary fields the room UI
 * renders (date, new/rotated counts, primary city, status, notion +
 * Jarvis sync timestamps). Used by OwnerRadarPanel on mount and after
 * a manual run-batch trigger.
 *
 * Auth: standard Supabase session (room is gated by middleware along
 * with the rest of HQ).
 */

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }

  const { data, error } = await supabase
    .from("owner_radar_batches")
    .select(
      "id, batch_date, new_count, rotated_count, primary_city, status, notion_page_id, jarvis_pushed_at",
    )
    .order("batch_date", { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message, batches: [] },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, batches: data ?? [] });
}
