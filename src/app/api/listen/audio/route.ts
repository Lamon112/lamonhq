/**
 * Audio proxy for /listen page.
 * Streams ConvAI conversation audio to authenticated browser.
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
    return new NextResponse("Unauthorized", { status: 401 });
  }
  if (!conv) {
    return new NextResponse("Missing conv", { status: 400 });
  }

  const res = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversations/${conv}/audio`,
    { headers: { "xi-api-key": KEY } }
  );

  if (!res.ok || !res.body) {
    return new NextResponse(`ConvAI ${res.status}`, { status: res.status });
  }

  return new NextResponse(res.body, {
    status: 200,
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "audio/mpeg",
      "Cache-Control": "no-store",
    },
  });
}
