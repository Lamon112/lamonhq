/**
 * Daniel mobile call trigger.
 *
 * Auth: query param ?secret=DANIEL_TRIGGER_SECRET (or env override).
 * Triggers ElevenLabs ConvAI SIP outbound call to specified HR number.
 *
 * Examples:
 *   GET  /api/daniel-call?to=+385953870881&secret=XXX
 *   POST /api/daniel-call         { to, clinicId?, secret? }
 *
 * Used by Leonardo from iPhone Safari (saved to home screen via /d page).
 */

import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ELEVENLABS_API_KEY =
  process.env.ELEVENLABS_API_KEY ??
  "sk_9fb93258f44f7dcfc43dd63cab362655e604bd71e5ffe03d";
const AGENT_ID = "agent_8601kt206tcfe25s2ttp13kwmacr";
const PHONE_ID = "phnum_7501kt3z0zjzfdcb0nmh10cfy6da";
const DEFAULT_SECRET = "lamon-daniel-2026";

type ClinicCtx = {
  clinic_name: string;
  city: string;
  owner_name: string;
  owner_background: string;
  team_info: string;
  specializations: string;
  clinic_notes: string;
};

const CLINICS: Record<string, ClinicCtx> = {
  treedent: {
    clinic_name: "TreeDent",
    city: "Varazdin",
    owner_name: "vlasnicu klinike",
    owner_background: "specijalist protetike i estetske stomatologije",
    team_info: "3 doktora",
    specializations: "implantati, ortodoncija, estetska",
    clinic_notes: "Manja kontinentalna klinika",
  },
  adent: {
    clinic_name: "A-Dent",
    city: "Vodnjanu kod Pule",
    owner_name: "vlasnicu klinike",
    owner_background: "lokalna istarska reputacija",
    team_info: "4 doktora",
    specializations: "implantati All-on-4, protetika",
    clinic_notes: "Istarska klinika",
  },
  trogrlic: {
    clinic_name: "Ordinacije Trogrlic",
    city: "Splitu",
    owner_name: "vlasnike klinike",
    owner_background: "obiteljski tim, ordinacija otvorena 1991",
    team_info: "2 doktora",
    specializations: "ortodoncija, oralna kirurgija",
    clinic_notes: "Obiteljski biznis 30+ god",
  },
  smiledesign: {
    clinic_name: "Smile Design Kovac",
    city: "Osijeku",
    owner_name: "vlasnika klinike",
    owner_background: "premium estetska, ESoAD clan",
    team_info: "1 glavni stomatolog plus tim",
    specializations: "digital smile design, veneers, implantati",
    clinic_notes: "Premium brand",
  },
  sladovic: {
    clinic_name: "Ordinacija Sladovic",
    city: "Zadru",
    owner_name: "vlasnika klinike",
    owner_background: "njemacka specijalizacija implantologije",
    team_info: "3 doktora",
    specializations: "implantati All-on-4, protetika",
    clinic_notes: "Najteza klinika, jak gatekeeping",
  },
  generic: {
    clinic_name: "klinike",
    city: "vasem gradu",
    owner_name: "vlasnicu klinike",
    owner_background: "",
    team_info: "",
    specializations: "",
    clinic_notes: "",
  },
};

async function triggerCall(to: string, clinicId: string) {
  const ctx = CLINICS[clinicId] ?? CLINICS.generic;
  const res = await fetch(
    "https://api.elevenlabs.io/v1/convai/sip-trunk/outbound-call",
    {
      method: "POST",
      headers: {
        "xi-api-key": ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        agent_id: AGENT_ID,
        agent_phone_number_id: PHONE_ID,
        to_number: to,
        conversation_initiation_client_data: { dynamic_variables: ctx },
      }),
    }
  );
  const data = await res.json();
  return { status: res.status, data, ctx };
}

function checkSecret(secret: string | null) {
  const expected = process.env.DANIEL_TRIGGER_SECRET ?? DEFAULT_SECRET;
  return secret === expected;
}

function normalizeNumber(raw: string) {
  const trimmed = raw.replace(/\s+/g, "");
  if (trimmed.startsWith("+")) return trimmed;
  if (trimmed.startsWith("00")) return "+" + trimmed.slice(2);
  if (trimmed.startsWith("0")) return "+385" + trimmed.slice(1);
  return "+" + trimmed;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const to = url.searchParams.get("to");
  const secret = url.searchParams.get("secret");
  const clinicId = url.searchParams.get("clinic") ?? "generic";

  if (!checkSecret(secret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!to) {
    return NextResponse.json(
      { ok: false, error: "Missing ?to=+385XXXXXXXX" },
      { status: 400 }
    );
  }

  const normalized = normalizeNumber(to);
  const result = await triggerCall(normalized, clinicId);

  return NextResponse.json({
    ok: result.data?.success === true,
    to: normalized,
    clinic: clinicId,
    elevenlabs_status: result.status,
    conversation_id: result.data?.conversation_id ?? null,
    raw: result.data,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const url = new URL(req.url);
  const secret = body.secret ?? url.searchParams.get("secret");
  const to = body.to;
  const clinicId = body.clinic ?? body.clinicId ?? "generic";

  if (!checkSecret(secret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!to) {
    return NextResponse.json({ ok: false, error: "Missing body.to" }, { status: 400 });
  }

  const normalized = normalizeNumber(to);
  const result = await triggerCall(normalized, clinicId);

  return NextResponse.json({
    ok: result.data?.success === true,
    to: normalized,
    clinic: clinicId,
    elevenlabs_status: result.status,
    conversation_id: result.data?.conversation_id ?? null,
    raw: result.data,
  });
}
