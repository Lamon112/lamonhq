/**
 * Inngest cron: daily 09:00 Zagreb — health-check Instagram access token.
 *
 * Why this exists (Leonardo 2026-05-18):
 *   Meta Instagram Business Login tokens last ~60 days. If a token dies
 *   tiho (silently expires or gets revoked), the entire IG auto-responder
 *   pipeline stops working — comments + DMs no longer get auto-replies,
 *   no log, no alert, just silent revenue leak. This cron is the safety
 *   net so Leonardo gets a Jarvis ping ≥7 days before the token dies and
 *   has time to regenerate.
 *
 * Two checks per run:
 *
 *   1. LIVENESS — call /me with token. If 401/expired/revoked → IMMEDIATE
 *      alert "TOKEN DEAD, regenerate now".
 *
 *   2. EXPIRY HORIZON — compare today vs IG_TOKEN_ISSUED_AT env var (set
 *      when Leonardo regenerates token via Meta dashboard). If we're
 *      ≥53 days in (60-day token, 7-day warning), alert "expires in N days".
 *      Re-alerts every 24h until token rotated and IG_TOKEN_ISSUED_AT
 *      env var updated.
 *
 * Setup requirements:
 *   - Env vars: IG_PAGE_ACCESS_TOKEN, IG_TOKEN_ISSUED_AT (YYYY-MM-DD)
 *   - Telegram integration row (notify_followups flag respected)
 *
 * Cost: 1 Meta API call + 1 Telegram message per day = negligible.
 */

import { inngest } from "../client";
import { pushTelegramNotification } from "@/app/actions/telegram";

const IG_TOKEN_LIFETIME_DAYS = 60;
const ALERT_THRESHOLD_DAYS = 7;

export const igTokenMonitor = inngest.createFunction(
  {
    id: "ig-token-monitor",
    name: "IG token expiry monitor (daily 09:00 Zagreb)",
    triggers: [{ cron: "TZ=Europe/Zagreb 0 9 * * *" }],
  },
  async ({ step }) => {
    const token = process.env.IG_PAGE_ACCESS_TOKEN;
    const issuedAt = process.env.IG_TOKEN_ISSUED_AT;

    if (!token) {
      // No token at all — nothing to monitor; alert and exit
      await step.run("alert-no-token", async () => {
        await pushTelegramNotification(
          "followups",
          `🚨 IG token monitor: IG_PAGE_ACCESS_TOKEN env var missing. Auto-responder ne radi. Set token u Vercel ASAP.\n\n— Jarvis`,
        );
      });
      return { ok: false, reason: "no_token" };
    }

    // ─── Check 1: liveness ────────────────────────────────────────
    // Unified return shape (always has all fields) so TS doesn't fight us
    // with discriminated unions after step.run JSON-serialization.
    const livenessResult: {
      alive: boolean;
      status: number;
      username: string;
      error: string;
    } = await step.run("liveness-check", async () => {
      try {
        const res = await fetch(
          `https://graph.instagram.com/v21.0/me?fields=id,username&access_token=${encodeURIComponent(token)}`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const json = (await res.json()) as { id?: string; username?: string };
          return {
            alive: true,
            status: res.status,
            username: json.username ?? "unknown",
            error: "",
          };
        }
        const errorText = await res.text();
        return {
          alive: false,
          status: res.status,
          username: "",
          error: errorText.slice(0, 300),
        };
      } catch (e) {
        return {
          alive: false,
          status: 0,
          username: "",
          error: e instanceof Error ? e.message : String(e),
        };
      }
    });

    if (!livenessResult.alive) {
      await step.run("alert-token-dead", async () => {
        await pushTelegramNotification(
          "followups",
          `🚨 LEONARDO — IG TOKEN MRTAV!\n\nGraph API vraća: HTTP ${livenessResult.status}\n"${livenessResult.error}"\n\nIG Auto-Responder NE RADI. Svaki novi komentar i DM ide u prazno.\n\n👉 Regeneriraj token:\nhttps://developers.facebook.com/apps/959973776888232/instagram-business/API-Setup/\n\nKlikni Refresh na povezanom @sidequestshr → pošalji mi novi token.\n\n— Jarvis`,
        );
      });
      return {
        ok: false,
        reason: "token_dead",
        status: livenessResult.status,
      };
    }

    // ─── Check 2: expiry horizon ──────────────────────────────────
    let daysRemaining: number | null = null;
    if (issuedAt) {
      const issuedTime = new Date(issuedAt).getTime();
      if (!Number.isNaN(issuedTime)) {
        const ageMs = Date.now() - issuedTime;
        const ageDays = ageMs / (1000 * 60 * 60 * 24);
        daysRemaining = Math.round(IG_TOKEN_LIFETIME_DAYS - ageDays);

        const days = daysRemaining;
        if (days <= ALERT_THRESHOLD_DAYS && days > 0) {
          await step.run("alert-expiry-soon", async () => {
            await pushTelegramNotification(
              "followups",
              `⏰ IG TOKEN — istek za ${days} ${days === 1 ? "dan" : days < 5 ? "dana" : "dana"}\n\nToken je izdat ${issuedAt}. Život ~60 dana → istječe ${new Date(issuedTime + IG_TOKEN_LIFETIME_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}.\n\n👉 Regeneriraj sad da izbjegnemo downtime:\nhttps://developers.facebook.com/apps/959973776888232/instagram-business/API-Setup/\n\n— Jarvis`,
            );
          });
        } else if (days <= 0) {
          // Token theoretically expired but Meta /me still responding —
          // probably already auto-extended. Just note it.
          await step.run("alert-expiry-overdue", async () => {
            await pushTelegramNotification(
              "followups",
              `⚠ IG token: prema IG_TOKEN_ISSUED_AT (${issuedAt}) trebao bi biti istekao, ali još radi (Meta možda auto-extension). Sigurnije regenerirati + ažurirati env var.\n\n— Jarvis`,
            );
          });
        }
      }
    }

    return {
      ok: true,
      alive: true,
      username: livenessResult.username,
      daysRemaining,
      issuedAt: issuedAt ?? null,
    };
  },
);
