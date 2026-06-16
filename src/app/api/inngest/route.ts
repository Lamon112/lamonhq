/**
 * Inngest webhook endpoint — Inngest cloud (or local dev server) calls
 * this URL to introspect and execute registered functions.
 *
 * In production, configure your Inngest app to point at:
 *   https://lamon-hq.vercel.app/api/inngest
 *
 * For local dev, run:
 *   npx inngest-cli@latest dev
 * Then set INNGEST_DEV=1 in .env.local.
 */

import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { agentResearch } from "@/lib/inngest/functions/agentResearch";
import { holmesPipeline } from "@/lib/inngest/functions/holmesPipeline";
import { dailyExpenseCron } from "@/lib/inngest/functions/dailyExpenseCron";
import { raidScanner } from "@/lib/inngest/functions/raidScanner";
import { autoReplyPoller } from "@/lib/inngest/functions/autoReplyPoller";
import { auditorCron } from "@/lib/inngest/functions/auditorCron";
import { telegramUserbotPoller } from "@/lib/inngest/functions/telegramUserbotPoller";
import { nicheHunterCron } from "@/lib/inngest/functions/nicheHunterCron";
import { videoIntelImport } from "@/lib/inngest/functions/videoIntelImport";
import { scriptGenerator } from "@/lib/inngest/functions/scriptGenerator";
import { igTokenMonitor } from "@/lib/inngest/functions/igTokenMonitor";
import { igCommentBackfill } from "@/lib/inngest/functions/igCommentBackfill";
import { ownerRadarCron } from "@/lib/inngest/functions/ownerRadarCron";
import { rivaSyntheticTest } from "@/lib/inngest/functions/rivaSyntheticTest";
import { rivaQaCron } from "@/lib/inngest/functions/rivaQaCron";
import { morningBriefCron } from "@/lib/inngest/functions/morningBriefCron";
import {
  dailyFiveCron,
  dailyFiveManualTest,
} from "@/lib/inngest/functions/dailyFiveCron";
// NOTE: clinicCallerCron (AI Vapi voice) was a misunderstanding of
// Leonardov 2026-05-14 plan. Real plan = HIRE HUMAN COLD CALLER paid
// €200/close. The cron + Vapi webhook are kept in repo but NOT registered
// because they'd waste Inngest slots and we don't have Vapi env anyway.
// rivaSyntheticTest is the reliability check for the demo Riva assistant
// (see Notion: Riva Reliability Protocol v1) — runs daily, pings vendor
// status + Vapi 24h error rate, alerts on red signals only.

// Vercel function-level maxDuration. Inngest invokes our serverless
// function once per step; if any step takes longer than this it times
// out. Default is 10s (Hobby) / 60s (Pro). We bump to 300s (5 min) to
// give backfill / long agentResearch / scriptGenerator steps headroom.
// Vercel Pro plan is required for >60s.
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    agentResearch,
    holmesPipeline,
    dailyExpenseCron,
    raidScanner,
    autoReplyPoller,
    auditorCron,
    telegramUserbotPoller,
    nicheHunterCron,
    videoIntelImport,
    scriptGenerator,
    igTokenMonitor,
    igCommentBackfill,
    ownerRadarCron,
    rivaSyntheticTest,
    rivaQaCron,
    morningBriefCron,
    dailyFiveCron,
    dailyFiveManualTest,
  ],
  // Allow long-running steps without Vercel cutting them off — Inngest
  // takes over execution; this route only sends/receives step signals.
});
