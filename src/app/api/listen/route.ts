/**
 * Live conversation transcript proxy for /listen page.
 *
 * Polls ElevenLabs ConvAI for transcript + audio URL of an active or
 * recently-ended conversation. Used by Leonardo to listen-along to
 * Daniel's real cold calls.
 *
 * URL: /api/listen?conv=CONVERSATION_ID&secret=XXX
 */

import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEY =
  process.env.ELEVENLABS_API_KEY ??
  "sk_9fb93258f44f7dcfc43dd63cab362655e604bd71e5ffe03d";
const DEFAULT_SECRET = "lamon-daniel-2026";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const conv = url.searchParams.get("conv");
  const secret = url.searchParams.get("secret");

  const expected = process.env.DANIEL_TRIGGER_SECRET ?? DEFAULT_SECRET;
  if (secret !== expected) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!conv) {
    return NextResponse.json({ ok: false, error: "Missing ?conv=" }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversations/${conv}`,
      { headers: { "xi-api-key": KEY }, cache: "no-store" }
    );
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `ConvAI ${res.status}` },
        { status: res.status }
      );
    }
    const data = await res.json();

    const transcript = (data.transcript || [])
      .filter((t: { message?: string }) => t.message?.trim())
      .map((t: { role: string; message: string; time_in_call_secs?: number }) => ({
        role: t.role,
        message: t.message,
        t: t.time_in_call_secs ?? 0,
      }));

    return NextResponse.json({
      ok: true,
      status: data.status, // "in-progress" | "done" | "failed"
      duration: data.metadata?.call_duration_secs ?? 0,
      transcript,
      hasAudio: !!data.has_audio,
      audioUrl: data.has_audio
        ? `/api/listen/audio?conv=${conv}&secret=${secret}`
        : null,
      termination: data.metadata?.termination_reason ?? null,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
