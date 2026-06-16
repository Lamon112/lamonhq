/**
 * Riva QA cron — nightly health audit of every Riva ConvAI agent.
 *
 * Runs daily at 03:00 Zagreb (after Auditor 02:00, before the Reliability
 * vendor-status check at 09:00). For each agent, audits live config + runs
 * the audio word-eating differential, then writes a riva_qa_runs row.
 *
 * Philosophy (matches rivaSyntheticTest): silence = success. Only pages
 * Leonardo via Jarvis when an agent comes back fail/error — i.e. a
 * regression (word-eating returned, end_call removed, interruptions flipped,
 * or the API errored). A clean fleet sends no Telegram noise.
 *
 * One Inngest step per agent so each agent's ~24 TTS/STT calls get their own
 * Vercel function timeout budget; if one agent errors it doesn't kill the rest.
 */

import { createClient } from "@supabase/supabase-js";
import { inngest } from "../client";
import { RIVA_AGENTS, auditAgent, type RivaAuditResult } from "@/lib/rivaQa";
import { pushTelegramNotification } from "@/app/actions/telegram";

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service env not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const rivaQaCron = inngest.createFunction(
  {
    id: "riva-qa-nightly-audit",
    name: "Riva QA — nightly config + audio audit of all agents",
    retries: 1,
    triggers: [{ cron: "TZ=Europe/Zagreb 0 3 * * *" }],
  },
  async ({ step }) => {
    const supabase = getServiceSupabase();
    const summaries: Array<{ name: string; status: string; eaten: string[]; issues: string[] }> = [];

    for (const agent of RIVA_AGENTS) {
      const result: RivaAuditResult = await step.run(`audit-${agent.key}`, async () => {
        const r = await auditAgent(agent);
        await supabase.from("riva_qa_runs").insert({
          agent_key: r.agentKey,
          agent_name: r.agentName,
          agent_id: agent.agentId,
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
          triggered_by: "cron",
        });
        return r;
      });
      summaries.push({ name: result.agentName, status: result.status, eaten: result.eatenWords, issues: result.issues });
    }

    const broken = summaries.filter((s) => s.status === "fail" || s.status === "error");

    if (broken.length > 0) {
      await step.run("notify-jarvis", async () => {
        const lines = broken.map((b) => `• *${b.name}* (${b.status}): ${b.issues.join("; ") || b.eaten.join(", ") || "provjeri"}`);
        await pushTelegramNotification(
          "alerts",
          `🎙 *RIVA QA — REGRESIJA*\n\n${lines.join("\n")}\n\nProvjeri Riva QA sobu u HQ. _— Jarvis_`,
          undefined,
          { parseMode: "Markdown" },
        );
      });
    }

    return {
      ran: true,
      audited: summaries.length,
      broken: broken.length,
      summaries,
      alerted: broken.length > 0,
    };
  },
);
