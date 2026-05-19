/**
 * Emergency kill switch — pause Telegram userbot auto-reply.
 *
 * Sets telegram_poller_state.paused=true so the next Inngest tick
 * (within 60s) sees the flag and short-circuits.
 *
 * Run:  npx vercel env run -- node scripts/pause-telegram-poller.mjs
 * Resume: pass --resume flag
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const resume = process.argv.includes("--resume");
const paused = !resume;

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await supabase
  .from("telegram_poller_state")
  .upsert(
    {
      id: 1,
      paused,
      notes: paused
        ? `PAUSED ${new Date().toISOString()} — emergency kill (auto-reply mis-firing on non-keyword DMs)`
        : `RESUMED ${new Date().toISOString()}`,
    },
    { onConflict: "id" },
  )
  .select()
  .single();

if (error) {
  console.error("FAILED:", error.message);
  process.exit(1);
}

console.log(paused ? "✅ PAUSED" : "✅ RESUMED");
console.log("State:", JSON.stringify(data, null, 2));
