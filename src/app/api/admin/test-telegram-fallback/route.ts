/**
 * POST /api/admin/test-telegram-fallback — verifies that
 * pushTelegramNotification works in a cron-like context (no
 * authenticated user, no userId argument). This route deliberately
 * exercises the service-role fallback added 2026-05-19 to fix the
 * Jarvis "samo Dobro jutro" bug.
 *
 * Auth: x-backfill-secret header. Same as other admin routes.
 *
 * Body: { kind?: "briefing" | "followups" | "inbound" = "followups",
 *         text?: string }
 */

import { NextResponse, type NextRequest } from "next/server";
import { pushTelegramNotification } from "@/app/actions/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.BACKFILL_SECRET;
  const provided = req.headers.get("x-backfill-secret");
  if (!secret || provided !== secret) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }

  let body: { kind?: "briefing" | "followups" | "inbound"; text?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }
  const kind = body.kind ?? "followups";
  const text =
    body.text ??
    `🧪 *Test fallback ping*\n\nAko ovo vidiš — \`pushTelegramNotification\` radi iz cron contexta (no auth user, no userId arg). Jarvis je natrag.\n\n— Jarvis`;

  await pushTelegramNotification(kind, text);

  return NextResponse.json({
    ok: true,
    note: "If you received this in Telegram, the fallback works. If not, check Vercel logs.",
    kind,
  });
}
