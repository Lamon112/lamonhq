/**
 * Owner Radar daily cron — 06:00 Zagreb (04:00 UTC summer / 05:00 UTC
 * winter; we schedule 04:00 UTC and accept the DST drift, matching the
 * other HQ crons which also use fixed-UTC cron strings).
 *
 * Discovers 5 new premium dental clinics, enriches the 100-param profile,
 * scores them, drafts the IG DM, writes a batch row, and pushes Notion +
 * Jarvis. Personal IG is left for the browser-assisted resolve-ig step
 * (see instagramSearch.ts) so we never risk @lamon.leonardo's account.
 *
 * Q5: 5/day to start. Bump newTarget/rotatedTarget once validated.
 */

import { createClient } from "@supabase/supabase-js";
import { inngest } from "../client";
import { runDailyBatch } from "@/lib/ownerRadarBatch";

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase env not set");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const ownerRadarCron = inngest.createFunction(
  {
    id: "owner-radar-daily",
    name: "Owner Radar — daily 5-clinic batch",
    retries: 1,
    triggers: [{ cron: "0 4 * * *" }], // 06:00 Zagreb (CEST)
  },
  async ({ step }) => {
    const supabase = getServiceSupabase();

    const result = await step.run("run-daily-batch", async () => {
      return runDailyBatch(supabase, {
        newTarget: 5,
        rotatedTarget: 0,
      });
    });

    return result;
  },
);
