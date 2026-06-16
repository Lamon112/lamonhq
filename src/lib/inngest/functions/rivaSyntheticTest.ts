/**
 * Riva Reliability Protocol v1 — Sloj 2 (Detection): synthetic daily test.
 *
 * Runs daily at 09:00 Zagreb (Leonardo's morning coffee, before any
 * client-facing outbound). Checks:
 *
 *   1. Vendor status pages (Deepgram, OpenAI, Anthropic, ElevenLabs, Vapi,
 *      Twilio) — if any vendor reports an incident, alert immediately.
 *   2. Vapi call history last 24h — error rate, total volume, vendor
 *      pattern. If error rate > 10% OR 2+ failed calls in a row, alert.
 *
 * On clean run (all green + no errors), the cron does NOT spam Telegram —
 * silence is success. Only fires alerts on red signals. This avoids
 * alert fatigue.
 *
 * Future (Faza 2): actual outbound test call to a dedicated test phone
 * that auto-answers + verifies transcript end-to-end. Requires a
 * Vapi-owned test number + a webhook receiver that picks up. For now
 * status + history are 80% of the value with 10% of the build cost.
 *
 * See Notion: "Riva Reliability Protocol v1 — kanonska referenca".
 */

import { inngest } from "../client";
import { pushTelegramNotification } from "@/app/actions/telegram";

interface VendorStatus {
  vendor: string;
  url: string;
  ok: boolean;
  detail?: string;
}

/**
 * Hit a vendor's public status summary endpoint. Almost every status
 * page exposes `/api/v2/status.json` (Statuspage.io standard) or a
 * similar JSON; we try the common pattern and fall back to OK if
 * unreachable (we don't want a flaky status page to itself page us).
 */
async function checkStatusPage(
  vendor: string,
  baseUrl: string,
): Promise<VendorStatus> {
  // Statuspage.io standard endpoint
  const candidates = [
    `${baseUrl}/api/v2/status.json`,
    `${baseUrl}/api/v2/summary.json`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        status?: { indicator?: string; description?: string };
      };
      const indicator = json?.status?.indicator ?? "none";
      // statuspage.io indicators: "none" (OK), "minor", "major", "critical"
      const ok = indicator === "none";
      return {
        vendor,
        url: baseUrl,
        ok,
        detail: ok ? undefined : json?.status?.description ?? indicator,
      };
    } catch {
      // try next candidate
    }
  }
  // Couldn't reach status page — assume OK (don't false-alarm)
  return { vendor, url: baseUrl, ok: true, detail: "(status check skipped)" };
}

interface VapiCallSummary {
  total: number;
  failed: number;
  errorRate: number;
  consecutiveFails: number;
  lastFailReason?: string;
}

/**
 * Query Vapi for calls in the last 24h. Returns summary stats.
 * Vapi API: GET /call?createdAtGt=<iso>&limit=100
 */
async function fetchVapiCallsLast24h(): Promise<VapiCallSummary | null> {
  const key = process.env.VAPI_API_KEY;
  if (!key) return null;
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  try {
    const res = await fetch(
      `https://api.vapi.ai/call?createdAtGt=${encodeURIComponent(since)}&limit=100`,
      { headers: { Authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return null;
    const calls = (await res.json()) as Array<{
      endedReason?: string;
      status?: string;
    }>;
    if (!Array.isArray(calls)) return null;

    const total = calls.length;
    const failed = calls.filter((c) => {
      const r = (c.endedReason ?? "").toLowerCase();
      return r.includes("error") || r.includes("fault") || r.includes("failed");
    }).length;

    // Count consecutive fails from most recent (Vapi returns newest first)
    let consecutive = 0;
    for (const c of calls) {
      const r = (c.endedReason ?? "").toLowerCase();
      if (r.includes("error") || r.includes("fault") || r.includes("failed")) {
        consecutive++;
      } else {
        break;
      }
    }

    const lastFail = calls.find((c) => {
      const r = (c.endedReason ?? "").toLowerCase();
      return r.includes("error") || r.includes("fault") || r.includes("failed");
    });

    return {
      total,
      failed,
      errorRate: total > 0 ? failed / total : 0,
      consecutiveFails: consecutive,
      lastFailReason: lastFail?.endedReason,
    };
  } catch {
    return null;
  }
}

export const rivaSyntheticTest = inngest.createFunction(
  {
    id: "riva-synthetic-test",
    name: "Riva — daily reliability check (vendor status + 24h error rate)",
    retries: 0, // we don't want retries spamming alerts
    triggers: [{ cron: "TZ=Europe/Zagreb 0 9 * * *" }],
  },
  async ({ step }) => {
    // 1. Check vendor status pages in parallel
    const vendors = await step.run("check-vendor-status", async () => {
      return Promise.all([
        checkStatusPage("Deepgram", "https://status.deepgram.com"),
        checkStatusPage("OpenAI", "https://status.openai.com"),
        checkStatusPage("Anthropic", "https://status.anthropic.com"),
        checkStatusPage("ElevenLabs", "https://status.elevenlabs.io"),
        checkStatusPage("Vapi", "https://status.vapi.ai"),
        checkStatusPage("Twilio", "https://status.twilio.com"),
      ]);
    });

    const downVendors = vendors.filter((v) => !v.ok);

    // 2. Query Vapi call history for last 24h
    const callSummary = await step.run(
      "fetch-vapi-24h-summary",
      fetchVapiCallsLast24h,
    );

    // 3. Decide if we alert
    const issues: string[] = [];
    if (downVendors.length > 0) {
      issues.push(
        ...downVendors.map(
          (v) => `${v.vendor}: ${v.detail ?? "incident reported"}`,
        ),
      );
    }
    if (callSummary) {
      if (callSummary.consecutiveFails >= 2) {
        issues.push(
          `${callSummary.consecutiveFails} consecutive Vapi call failures (last reason: \`${callSummary.lastFailReason ?? "unknown"}\`)`,
        );
      }
      if (callSummary.total >= 10 && callSummary.errorRate > 0.1) {
        issues.push(
          `Vapi 24h error rate ${(callSummary.errorRate * 100).toFixed(1)}% (${callSummary.failed}/${callSummary.total})`,
        );
      }
    }

    // 4. Alert ONLY if issues. Silence = success (no alert fatigue).
    if (issues.length > 0) {
      await step.run("push-alert", async () => {
        await pushTelegramNotification(
          "alerts",
          `⚠️ *RIVA DAILY CHECK — RED SIGNAL*\n\n` +
            issues.map((i) => `• ${i}`).join("\n") +
            `\n\nProvjeri Vapi log + vendor status. Auto-fallback bi trebao biti aktivan (Riva Reliability Protocol v1). _— Jarvis_`,
          undefined,
          { parseMode: "Markdown" },
        );
      });
    }

    return {
      ran: true,
      vendorsDown: downVendors.length,
      vendorSummary: vendors.map((v) => ({ vendor: v.vendor, ok: v.ok })),
      callSummary,
      alerted: issues.length > 0,
      issues,
    };
  },
);
