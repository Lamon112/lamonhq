/**
 * Morning Brief cron — runs the agentic department meeting every morning at
 * 06:30 Zagreb so the day's top-5 priorities are ready in the Command Center
 * before Leonardo opens the computer, and pushes the summary via Jarvis.
 * Built 2026-06-15.
 */

import { createClient } from "@supabase/supabase-js";
import { inngest } from "../client";
import { runMorningBrief } from "@/lib/morningBrief";
import { pushTelegramNotification } from "@/app/actions/telegram";

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service env not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const morningBriefCron = inngest.createFunction(
  {
    id: "morning-brief",
    name: "Command Center — jutarnji agentski brief (06:30)",
    retries: 1,
    triggers: [{ cron: "TZ=Europe/Zagreb 30 6 * * *" }],
  },
  async ({ step }) => {
    const brief = await step.run("generate-and-store", async () => {
      const b = await runMorningBrief();
      const sb = getServiceSupabase();
      await sb.from("morning_briefs").insert({
        generated_at: b.generatedAt,
        triggered_by: "cron",
        focus: b.focus,
        priorities: b.priorities,
        departments: b.departments,
        model: b.model,
      });
      return b;
    });

    await step.run("notify-jarvis", async () => {
      const lines = brief.priorities.map((p) => `${p.rank}. ${p.domain} ${p.title}`).join("\n");
      await pushTelegramNotification(
        "briefing",
        `🌅 *Jutarnji brief*\n\n_${brief.focus || "Fokus: zatvori prva 3 klijenta."}_\n\n${lines || "(nema prioriteta)"}\n\nDetalji u Command Center sobi. — Jarvis`,
        undefined,
        { parseMode: "Markdown" },
      );
    });

    return { ok: true, priorities: brief.priorities.length };
  },
);
