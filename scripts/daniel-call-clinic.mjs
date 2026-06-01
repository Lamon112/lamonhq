#!/usr/bin/env node
/**
 * Pokrene production Daniel cold caller poziv stvarnoj klinici.
 *
 * Run:
 *   node scripts/daniel-call-clinic.mjs <clinic-name> <+385-broj>
 *
 * Primjer:
 *   node scripts/daniel-call-clinic.mjs "Apex Dental Zagreb" +38591XXXXXXX
 *
 * Vapi zove navedeni broj iz HR phone number-a (Telnyx),
 * Daniel vodi razgovor po system prompt-u,
 * post-call webhook update-a clinic_call_attempts tabelu,
 * outcome notifikacija ide na Telegram.
 *
 * Prereq u .env.local:
 *   VAPI_API_KEY
 *   VAPI_PRODUCTION_DANIEL_ID   (iz create-production-daniel.mjs output-a)
 *   VAPI_PHONE_NUMBER_ID        (HR Telnyx broj, kreira se kroz Vapi dashboard)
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
const DANIEL_ID = env.VAPI_PRODUCTION_DANIEL_ID;
const PHONE_NUMBER_ID = env.VAPI_PHONE_NUMBER_ID;

const [, , clinicName, phoneNumber] = process.argv;

if (!clinicName || !phoneNumber) {
  console.error("Usage: node scripts/daniel-call-clinic.mjs \"<Clinic Name>\" <+385...>");
  console.error("\nExample: node scripts/daniel-call-clinic.mjs \"Apex Dental Zagreb\" +385917890084");
  process.exit(1);
}

if (!VAPI_KEY) { console.error("ERROR: VAPI_API_KEY missing"); process.exit(2); }
if (!DANIEL_ID) { console.error("ERROR: VAPI_PRODUCTION_DANIEL_ID missing — run create-production-daniel.mjs first"); process.exit(2); }
if (!PHONE_NUMBER_ID) { console.error("ERROR: VAPI_PHONE_NUMBER_ID missing — nabavi HR Telnyx broj kroz Vapi dashboard prvo"); process.exit(2); }
if (!phoneNumber.startsWith("+")) {
  console.error("ERROR: phone number must be E.164 (+385...)");
  process.exit(2);
}

async function placeCall() {
  console.log(`[daniel-call] clinic: ${clinicName}`);
  console.log(`[daniel-call] calling: ${phoneNumber}`);
  console.log(`[daniel-call] assistant: ${DANIEL_ID.slice(0, 8)}...`);

  const res = await fetch("https://api.vapi.ai/call/phone", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${VAPI_KEY}`,
    },
    body: JSON.stringify({
      assistantId: DANIEL_ID,
      phoneNumberId: PHONE_NUMBER_ID,
      customer: {
        number: phoneNumber,
        name: clinicName,
      },
      assistantOverrides: {
        variableValues: {
          clinicName,
        },
      },
      metadata: {
        kind: "production_daniel",
        clinic_name: clinicName,
        started_at: new Date().toISOString(),
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`ERROR: Vapi ${res.status}: ${body.slice(0, 400)}`);
    process.exit(3);
  }

  const data = await res.json();
  console.log(`\n[daniel-call] CALL QUEUED ✓`);
  console.log(`[daniel-call] Call ID: ${data.id}`);
  console.log(`[daniel-call] Status: ${data.status}`);
  console.log(`\nDaniel zove ${clinicName} za 5-30 sek.`);
  console.log(`Post-call izvještaj: https://dashboard.vapi.ai/calls/${data.id}`);
  console.log(`Telegram alert ide na "briefing" kanal kad razgovor završi.`);
}

placeCall().catch((e) => { console.error("FATAL:", e); process.exit(1); });
