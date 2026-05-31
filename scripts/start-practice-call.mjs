#!/usr/bin/env node
/**
 * Pokrene jednu Practice trening sesiju.
 *
 * Run:
 *   node scripts/start-practice-call.mjs <persona> <your-mobile-number>
 *
 * Primjeri:
 *   node scripts/start-practice-call.mjs owner_skeptical +385912345678
 *   node scripts/start-practice-call.mjs sales_doc_warm +385917890084
 *
 * Mapira na env varijable iz create-practice-assistants.mjs output-a.
 *
 * Vapi zove TVOJ broj, "persona" je on the other side — odgovaraš na poziv
 * i vježbaš ko stvarna situacija.
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = resolve(__dirname, "..", ".env.local");

function loadEnv() {
  let raw;
  try { raw = readFileSync(ENV_PATH, "utf8"); }
  catch (e) { console.error(`ERROR: cannot read ${ENV_PATH}`); process.exit(2); }
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#\r\n]*)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const env = loadEnv();
const VAPI_KEY = env.VAPI_API_KEY;
const PHONE_NUMBER_ID = env.VAPI_PHONE_NUMBER_ID; // outbound HR number

const PERSONA_MAP = {
  // Owner Practice
  "owner_skeptical": env.VAPI_OWNER_PRACTICE_SKEPTICAL_ID,
  "owner_tech": env.VAPI_OWNER_PRACTICE_TECH_ID,
  "owner_busy": env.VAPI_OWNER_PRACTICE_BUSY_ID,
  "owner_warm": env.VAPI_OWNER_PRACTICE_WARM_ID,
  // Sales Team Practice
  "sales_rec_friendly": env.VAPI_SALES_PRACTICE_REC_FRIENDLY_ID,
  "sales_rec_strict": env.VAPI_SALES_PRACTICE_REC_STRICT_ID,
  "sales_rec_distracted": env.VAPI_SALES_PRACTICE_REC_DISTRACTED_ID,
  "sales_doc_warm": env.VAPI_SALES_PRACTICE_DOC_WARM_ID,
  "sales_doc_skeptical": env.VAPI_SALES_PRACTICE_DOC_SKEPTICAL_ID,
  "sales_doc_distracted": env.VAPI_SALES_PRACTICE_DOC_DISTRACTED_ID,
};

const [, , personaKey, phoneNumber] = process.argv;

if (!personaKey || !phoneNumber) {
  console.error("Usage: node scripts/start-practice-call.mjs <persona> <+385...>");
  console.error("\nAvailable personas:");
  Object.keys(PERSONA_MAP).forEach((k) => console.error(`  ${k}`));
  process.exit(1);
}

const assistantId = PERSONA_MAP[personaKey];
if (!assistantId) {
  console.error(`ERROR: unknown persona "${personaKey}"`);
  console.error(`Available: ${Object.keys(PERSONA_MAP).join(", ")}`);
  process.exit(1);
}
if (!VAPI_KEY) { console.error("ERROR: VAPI_API_KEY missing"); process.exit(2); }
if (!PHONE_NUMBER_ID) { console.error("ERROR: VAPI_PHONE_NUMBER_ID missing"); process.exit(2); }
if (!phoneNumber.startsWith("+")) {
  console.error("ERROR: phone number must be E.164 format (+385...)");
  process.exit(2);
}

async function placeCall() {
  console.log(`[practice] persona: ${personaKey}`);
  console.log(`[practice] assistant: ${assistantId.slice(0, 8)}...`);
  console.log(`[practice] calling: ${phoneNumber}`);
  console.log(`[practice] from: ${PHONE_NUMBER_ID.slice(0, 8)}...`);

  const res = await fetch("https://api.vapi.ai/call/phone", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${VAPI_KEY}` },
    body: JSON.stringify({
      assistantId,
      phoneNumberId: PHONE_NUMBER_ID,
      customer: { number: phoneNumber, name: "Practice Trainee" },
      metadata: { kind: "practice", persona: personaKey, started_at: new Date().toISOString() },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`ERROR: Vapi ${res.status}: ${body.slice(0, 400)}`);
    process.exit(3);
  }

  const data = await res.json();
  console.log(`\n[practice] CALL QUEUED ✓`);
  console.log(`[practice] call ID: ${data.id}`);
  console.log(`[practice] status: ${data.status}`);
  console.log(`\nMobitel bi trebao zazvoniti za 5-30 sek.`);
  console.log(`Nakon poziva: vidi izvještaj na https://dashboard.vapi.ai/calls/${data.id}`);
}

placeCall().catch((e) => { console.error("FATAL:", e); process.exit(1); });
