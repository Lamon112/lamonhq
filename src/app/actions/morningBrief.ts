"use server";

/**
 * Morning Brief actions — run the agentic department meeting on demand and
 * load the latest brief. Engine lives in src/lib/morningBrief.ts.
 */

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { runMorningBrief, type MorningBrief, type Priority, type DeptFinding } from "@/lib/morningBrief";

function getServiceSupabase() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

export interface MorningBriefRow {
  id: string;
  generated_at: string;
  triggered_by: "cron" | "manual";
  focus: string | null;
  priorities: Priority[];
  departments: DeptFinding[];
  model: string | null;
}

export async function getLatestBrief(): Promise<MorningBriefRow | null> {
  try {
    const sb = getServiceSupabase();
    const { data } = await sb.from("morning_briefs").select("*").order("created_at", { ascending: false }).limit(1);
    return (data?.[0] as MorningBriefRow) ?? null;
  } catch {
    return null;
  }
}

export async function runMorningBriefNow(): Promise<{ ok: boolean; brief?: MorningBrief; persisted: boolean; error?: string }> {
  try {
    const brief = await runMorningBrief();
    let persisted = false;
    try {
      const sb = getServiceSupabase();
      const { error } = await sb.from("morning_briefs").insert({
        generated_at: brief.generatedAt,
        triggered_by: "manual",
        focus: brief.focus,
        priorities: brief.priorities,
        departments: brief.departments,
        model: brief.model,
      });
      if (!error) persisted = true;
    } catch {
      /* persistence unavailable (migration/key not set) — still return the brief */
    }
    return { ok: true, brief, persisted };
  } catch (e) {
    return { ok: false, persisted: false, error: e instanceof Error ? e.message : "unknown" };
  }
}
