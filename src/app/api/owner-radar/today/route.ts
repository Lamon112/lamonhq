/**
 * GET /api/owner-radar/today — today's Owner Radar batch + full
 * clinic profiles for each card.
 *
 * The OwnerRadarPanel calls this on mount; if a batch exists for the
 * current date, the panel renders 5-10 cards with profile + DM draft +
 * actions. Falls back gracefully when there's no batch yet (cron hasn't
 * fired, or it's a non-cron day).
 *
 * Auth: standard Supabase session (room is gated by middleware).
 */

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { OwnerRadarClinic } from "@/lib/agentOwnerRadar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface BatchPayload {
  id: string;
  batch_date: string;
  new_count: number;
  rotated_count: number;
  primary_city: string | null;
  status: string;
  clinic_ids: string[];
}

export async function GET() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }

  // Find the MOST RECENT batch row (not strictly today's). Leonardo
  // opens the room expecting to see his latest candidates regardless of
  // whether the 06:00 cron has produced a fresh batch yet — seeing
  // yesterday's 4 clinics beats an empty "pending" screen. The UI labels
  // the batch with its actual date + flags when it's not from today.
  const todayStr = new Date().toISOString().slice(0, 10);
  const { data: batch, error: batchErr } = await supabase
    .from("owner_radar_batches")
    .select(
      "id, batch_date, new_count, rotated_count, primary_city, status, clinic_ids",
    )
    .order("batch_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (batchErr) {
    return NextResponse.json(
      { ok: false, error: batchErr.message },
      { status: 500 },
    );
  }
  if (!batch) {
    return NextResponse.json({ ok: true, batch: null, clinics: [], isToday: false });
  }

  const b = batch as BatchPayload;
  const isToday = b.batch_date === todayStr;
  const ids = b.clinic_ids ?? [];
  if (ids.length === 0) {
    return NextResponse.json({ ok: true, batch: b, clinics: [], isToday });
  }

  // 2. Hydrate the clinic rows. Keep the order from clinic_ids since
  //    that's the rank we saved at batch creation time.
  const { data: rows, error: rowsErr } = await supabase
    .from("owner_radar_clinics")
    .select("*")
    .in("id", ids);
  if (rowsErr) {
    return NextResponse.json(
      { ok: false, error: rowsErr.message },
      { status: 500 },
    );
  }

  // Reorder to match the batch's saved rank (Supabase .in() doesn't
  // preserve order, so we manually re-sort by clinic_ids index).
  const indexById = new Map(ids.map((id, i) => [id, i]));
  const ordered = ((rows ?? []) as OwnerRadarClinic[]).sort((a, b1) => {
    const ai = indexById.get(a.id) ?? 999;
    const bi = indexById.get(b1.id) ?? 999;
    return ai - bi;
  });

  return NextResponse.json({
    ok: true,
    batch: b,
    clinics: ordered,
    isToday,
  });
}
