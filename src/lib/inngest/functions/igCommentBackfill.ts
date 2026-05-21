/**
 * Inngest event-triggered: scan @sidequestshr posts within window, send
 * auto-reply on every keyword-matched comment we haven't replied to yet.
 *
 * Purpose (Leonardo 2026-05-18): the live webhook only handles NEW
 * comments going forward. Older comments (last 14 days for Strategy 2
 * testing — later expanded to 90 days after validation) had no auto-reply.
 * This is revenue leak: each unreplied "INFO" / "AI" / "Brzo" comment
 * is a missed DM funnel start.
 *
 * Safety guardrails:
 *   - skip own comments (sidequestshr)
 *   - skip comments we already logged as 'sent' in ig_comment_events
 *   - skip comments that already have ANY reply from sidequestshr nested
 *     under them (covers cases where Leonardo manually replied earlier)
 *   - 2.5s delay between Meta API replies (avoid rate-flag)
 *   - hard stop if 3 consecutive replies fail (API issue, surface to TG)
 *   - hard cap: max 100 replies per backfill run (manual sanity)
 *
 * Trigger:
 *   await inngest.send({
 *     name: "ig/backfill.requested",
 *     data: { daysBack: 14, maxReplies: 100, dryRun: false }
 *   });
 *
 * Returns summary via Telegram + Inngest result. Tag Leonardo so he can
 * audit which comments got replied to.
 */

import { inngest } from "../client";
import { createClient } from "@supabase/supabase-js";
import { loadActiveTriggers, matchKeyword } from "@/lib/igKeywordMatcher";
import { replyToComment } from "@/lib/instagram";
import { varyReply } from "@/lib/replyVariation";
import { pushTelegramNotification } from "@/app/actions/telegram";

const GRAPH_API_BASE = "https://graph.instagram.com/v21.0";
const REPLY_DELAY_MS = 2500;
const MAX_CONSECUTIVE_FAILURES = 3;

function sb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

interface IgMedia {
  id: string;
  timestamp: string;
  caption?: string;
}

interface IgComment {
  id: string;
  text?: string;
  username?: string;
  timestamp: string;
  from?: { id: string; username?: string };
}

interface IgCommentWithReplies extends IgComment {
  replies?: { data: Array<{ username?: string }> };
}

async function fetchMedia(
  token: string,
  igUserId: string,
  sinceIso: string,
): Promise<IgMedia[]> {
  // Paginate until we hit a timestamp before sinceIso. Meta returns
  // newest first so we can break early.
  const out: IgMedia[] = [];
  let url:
    | string
    | undefined = `${GRAPH_API_BASE}/${igUserId}/media?fields=id,timestamp,caption&limit=25&access_token=${encodeURIComponent(token)}`;
  while (url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) break;
    const json = (await res.json()) as {
      data?: IgMedia[];
      paging?: { next?: string };
    };
    const data = json.data ?? [];
    let stopHere = false;
    for (const m of data) {
      if (m.timestamp < sinceIso) {
        stopHere = true;
        break;
      }
      out.push(m);
    }
    if (stopHere) break;
    url = json.paging?.next;
  }
  return out;
}

async function fetchComments(
  token: string,
  mediaId: string,
): Promise<IgCommentWithReplies[]> {
  const out: IgCommentWithReplies[] = [];
  let url:
    | string
    | undefined = `${GRAPH_API_BASE}/${mediaId}/comments?fields=id,text,username,timestamp,from,replies{username}&limit=50&access_token=${encodeURIComponent(token)}`;
  while (url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) break;
    const json = (await res.json()) as {
      data?: IgCommentWithReplies[];
      paging?: { next?: string };
    };
    out.push(...(json.data ?? []));
    url = json.paging?.next;
  }
  return out;
}

interface BackfillSummary {
  postsScanned: number;
  commentsTotal: number;
  alreadyReplied: number;
  unmatched: number;
  selfSkipped: number;
  sent: number;
  failed: number;
  errors: string[];
  dryRun: boolean;
  daysBack: number;
}

export const igCommentBackfill = inngest.createFunction(
  {
    id: "ig-comment-backfill",
    name: "IG comment backfill (manual trigger)",
    // Long-running by design — Inngest handles execution outside Vercel
    // serverless timeout.
    concurrency: { limit: 1 },
    triggers: [{ event: "ig/backfill.requested" }],
  },
  async ({ event, step }) => {
    const daysBack = Math.max(
      1,
      Math.min(90, Number((event.data as { daysBack?: number }).daysBack ?? 14)),
    );
    const maxReplies = Math.max(
      1,
      Math.min(
        500,
        Number((event.data as { maxReplies?: number }).maxReplies ?? 100),
      ),
    );
    const dryRun = Boolean(
      (event.data as { dryRun?: boolean }).dryRun ?? false,
    );

    const token = process.env.IG_PAGE_ACCESS_TOKEN;
    const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
    if (!token || !igUserId) {
      throw new Error("IG_PAGE_ACCESS_TOKEN or IG_BUSINESS_ACCOUNT_ID not set");
    }

    const sinceIso = new Date(
      Date.now() - daysBack * 24 * 60 * 60 * 1000,
    ).toISOString();

    // ─── Step 1: load triggers + media list ───
    const triggers = await step.run("load-triggers", () =>
      loadActiveTriggers(),
    );

    const media: IgMedia[] = await step.run("fetch-media", () =>
      fetchMedia(token, igUserId, sinceIso),
    );

    // ─── Step 2: iterate posts, scan comments, reply where matched ───
    const summary: BackfillSummary = {
      postsScanned: media.length,
      commentsTotal: 0,
      alreadyReplied: 0,
      unmatched: 0,
      selfSkipped: 0,
      sent: 0,
      failed: 0,
      errors: [],
      dryRun,
      daysBack,
    };

    let consecutiveFailures = 0;

    for (const m of media) {
      if (summary.sent >= maxReplies) break;
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        summary.errors.push(
          `Stopped early: ${MAX_CONSECUTIVE_FAILURES} consecutive Meta API failures (rate limit / token issue)`,
        );
        break;
      }

      // Process each post as its own step so Inngest can retry per-post
      // if Meta returns transient 5xx, and so the timeline is visible
      // in Inngest UI.
      const postSummary = await step.run(
        `process-post-${m.id}`,
        async (): Promise<{
          comments: number;
          alreadyReplied: number;
          unmatched: number;
          selfSkipped: number;
          sent: number;
          failed: number;
          errors: string[];
        }> => {
          const comments = await fetchComments(token, m.id);
          const local = {
            comments: comments.length,
            alreadyReplied: 0,
            unmatched: 0,
            selfSkipped: 0,
            sent: 0,
            failed: 0,
            errors: [] as string[],
          };

          for (const c of comments) {
            const fromId = c.from?.id ?? "";
            const fromUsername = c.from?.username ?? c.username ?? "";

            // Skip self
            if (
              fromId === igUserId ||
              fromUsername.toLowerCase() === "sidequestshr"
            ) {
              local.selfSkipped++;
              continue;
            }

            // Skip if sidequestshr has ANY reply nested under this comment
            // (covers prior auto-reply OR manual Leonardo reply)
            const alreadyHasOurReply = (c.replies?.data ?? []).some(
              (r) =>
                (r.username ?? "").toLowerCase() === "sidequestshr",
            );
            if (alreadyHasOurReply) {
              local.alreadyReplied++;
              continue;
            }

            // Skip if we already logged a successful reply in DB
            const supabase = sb();
            const { data: existing } = await supabase
              .from("ig_comment_events")
              .select("id, public_reply_status")
              .eq("ig_comment_id", c.id)
              .maybeSingle();
            if (existing && existing.public_reply_status === "sent") {
              local.alreadyReplied++;
              continue;
            }

            // Keyword match
            const match = matchKeyword(c.text ?? "", triggers);
            if (!match) {
              local.unmatched++;
              continue;
            }

            // Vary reply
            const replyText = await varyReply({
              base: match.comment_reply_text,
              triggerId: match.id,
              channel: "comment",
            });

            if (dryRun) {
              local.sent++;
              continue;
            }

            // Insert pending event first so we have a record even if API fails
            const { data: inserted } = await supabase
              .from("ig_comment_events")
              .upsert(
                {
                  ig_comment_id: c.id,
                  ig_post_id: m.id,
                  ig_user_id: fromId,
                  ig_username: fromUsername || null,
                  comment_text: c.text ?? "",
                  matched_trigger_id: match.id,
                  matched_keyword: match.keyword,
                  public_reply_status: "pending",
                },
                { onConflict: "ig_comment_id" },
              )
              .select("id")
              .single();
            const eventId = inserted?.id as string | undefined;

            // Send reply via Meta API
            const result = await replyToComment({
              commentId: c.id,
              message: replyText,
            });

            if (result.ok) {
              local.sent++;
              consecutiveFailures = 0;
              if (eventId) {
                await supabase
                  .from("ig_comment_events")
                  .update({
                    public_reply_status: "sent",
                    public_reply_text: replyText,
                    public_reply_at: new Date().toISOString(),
                  })
                  .eq("id", eventId);
              }
            } else {
              local.failed++;
              consecutiveFailures++;
              local.errors.push(
                `${c.id}: ${result.error.slice(0, 80)}`,
              );
              if (eventId) {
                await supabase
                  .from("ig_comment_events")
                  .update({
                    public_reply_status: "failed",
                    public_reply_error: result.error.slice(0, 500),
                  })
                  .eq("id", eventId);
              }
            }

            // Throttle so Meta doesn't flag us
            await new Promise((r) => setTimeout(r, REPLY_DELAY_MS));
          }

          return local;
        },
      );

      summary.commentsTotal += postSummary.comments;
      summary.alreadyReplied += postSummary.alreadyReplied;
      summary.unmatched += postSummary.unmatched;
      summary.selfSkipped += postSummary.selfSkipped;
      summary.sent += postSummary.sent;
      summary.failed += postSummary.failed;
      summary.errors.push(...postSummary.errors);
    }

    // ─── Step 3: Telegram summary ───
    await step.run("notify-jarvis", async () => {
      const dryNote = dryRun ? " (DRY RUN — nije slao ništa)" : "";
      const errorTail =
        summary.errors.length > 0
          ? `\n\n⚠ Greške (${summary.errors.length}):\n${summary.errors.slice(0, 5).join("\n")}${summary.errors.length > 5 ? `\n…+${summary.errors.length - 5} više` : ""}`
          : "";
      await pushTelegramNotification(
        "followups",
        `🔄 IG Backfill završen${dryNote}\n\n📊 Window: zadnjih ${summary.daysBack} dana\n📝 Postova skenirano: ${summary.postsScanned}\n💬 Komentara ukupno: ${summary.commentsTotal}\n\n✅ Auto-reply SENT: ${summary.sent}\n⏭ Već odgovoreno: ${summary.alreadyReplied}\n🔇 Bez keyword matcha: ${summary.unmatched}\n🤖 Self-skip: ${summary.selfSkipped}\n❌ Failed: ${summary.failed}${errorTail}\n\n— Jarvis`,
      );
    });

    return summary;
  },
);
