"use server";

/**
 * Riva QA server actions — load latest audit per agent + run an audit on demand.
 *
 * The audit logic lives in src/lib/rivaQa.ts (config + audio differential).
 * These actions persist results to riva_qa_runs and power the Riva QA room.
 */

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { RIVA_AGENTS, auditAgent, type RivaAuditResult } from "@/lib/rivaQa";

function getServiceSupabase() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

export interface RivaQaRunRow {
  id: string;
  agent_key: string;
  agent_name: string;
  agent_id: string | null;
  status: "clean" | "warn" | "fail" | "error";
  eaten_words: string[];
  issues: string[];
  error_text: string | null;
  model: string | null;
  voice_id: string | null;
  phoneme_count: number | null;
  has_end_call: boolean | null;
  disable_first_msg_interruptions: boolean | null;
  asr_keywords: number | null;
  result: RivaAuditResult | null;
  triggered_by: "cron" | "manual";
  created_at: string;
}

function resultToRow(r: RivaAuditResult, triggeredBy: "cron" | "manual") {
  return {
    agent_key: r.agentKey,
    agent_name: r.agentName,
    agent_id: RIVA_AGENTS.find((a) => a.key === r.agentKey)?.agentId ?? null,
    status: r.status,
    eaten_words: r.eatenWords,
    issues: r.issues,
    error_text: r.error ?? null,
    model: r.config?.model ?? null,
    voice_id: r.config?.voiceId ?? null,
    phoneme_count: r.config?.phonemeCount ?? null,
    has_end_call: r.config?.hasEndCall ?? null,
    disable_first_msg_interruptions: r.config?.disableFirstMsgInterruptions ?? null,
    asr_keywords: r.config?.asrKeywords ?? null,
    result: r as unknown as Record<string, unknown>,
    triggered_by: triggeredBy,
  };
}

/** In-memory display row (used to render fresh results even if persistence is unavailable). */
function resultToDisplayRow(r: RivaAuditResult): RivaQaRunRow {
  return {
    id: r.agentKey,
    agent_key: r.agentKey,
    agent_name: r.agentName,
    agent_id: RIVA_AGENTS.find((a) => a.key === r.agentKey)?.agentId ?? null,
    status: r.status,
    eaten_words: r.eatenWords,
    issues: r.issues,
    error_text: r.error ?? null,
    model: r.config?.model ?? null,
    voice_id: r.config?.voiceId ?? null,
    phoneme_count: r.config?.phonemeCount ?? null,
    has_end_call: r.config?.hasEndCall ?? null,
    disable_first_msg_interruptions: r.config?.disableFirstMsgInterruptions ?? null,
    asr_keywords: r.config?.asrKeywords ?? null,
    result: r,
    triggered_by: "manual",
    created_at: r.ranAt,
  };
}

/** Latest audit row per agent, in registry order. */
export async function getLatestRivaQaRuns(): Promise<RivaQaRunRow[]> {
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from("riva_qa_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error || !data) return [];
  const latest = new Map<string, RivaQaRunRow>();
  for (const row of data as RivaQaRunRow[]) {
    if (!latest.has(row.agent_key)) latest.set(row.agent_key, row);
  }
  return RIVA_AGENTS.map((a) => latest.get(a.key)).filter(Boolean) as RivaQaRunRow[];
}

/**
 * Run a fresh audit across all agents. Returns the freshly-computed rows so
 * the UI can render immediately. Persistence to riva_qa_runs is best-effort:
 * if the DB/service key isn't available (e.g. local dev) the audit still
 * returns results and just isn't saved (persisted=false).
 */
export async function runRivaQaAudit(): Promise<{ ok: boolean; rows: RivaQaRunRow[]; persisted: boolean; error?: string }> {
  try {
    let supabase: ReturnType<typeof getServiceSupabase> | null = null;
    try {
      supabase = getServiceSupabase();
    } catch {
      supabase = null;
    }

    const rows: RivaQaRunRow[] = [];
    let persisted = false;
    for (const agent of RIVA_AGENTS) {
      const result = await auditAgent(agent);
      rows.push(resultToDisplayRow(result));
      if (supabase) {
        try {
          const { error } = await supabase.from("riva_qa_runs").insert(resultToRow(result, "manual"));
          if (!error) persisted = true;
        } catch {
          /* persistence unavailable (table/key missing) — keep showing live result */
        }
      }
    }
    return { ok: true, rows, persisted };
  } catch (e) {
    return { ok: false, rows: [], persisted: false, error: e instanceof Error ? e.message : "unknown" };
  }
}
