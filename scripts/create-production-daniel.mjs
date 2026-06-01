#!/usr/bin/env node
/**
 * Provisioning production Daniel cold caller Vapi asistent.
 *
 * Odvojen od practice asistenata. Koristi:
 *   - Daniel voice clone (ELEVENLABS_DANIEL_VOICE_ID)
 *   - 2-tier fallback (Bella → Cartesia)
 *   - Anthropic Claude Sonnet 4.5 s clinic outreach playbook-om
 *   - Deepgram Nova-3 transcriber + AssemblyAI fallback
 *   - Riva Reliability Protocol v1 baked in
 *
 * Run: node scripts/create-production-daniel.mjs
 *
 * Prereq (.env.local):
 *   VAPI_API_KEY
 *   ELEVENLABS_DANIEL_VOICE_ID (kad Pro Voice Clone training završi)
 *   ELEVENLABS_HR_VOICE_ID (Bella fallback)
 *   CARTESIA_HR_VOICE_ID (opcijski, cross-vendor fallback)
 *
 * Output: VAPI_PRODUCTION_DANIEL_ID za .env.local
 *
 * Notion: "🛡️ Riva Reliability Protocol v1 — kanonska referenca"
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = resolve(__dirname, "..", ".env.local");

function loadEnv() {
  let raw;
  try { raw = readFileSync(ENV_PATH, "utf8"); }
  catch (e) {
    console.error(`ERROR: cannot read ${ENV_PATH}: ${e.message}`);
    process.exit(2);
  }
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#\r\n]*)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const env = loadEnv();
const VAPI_KEY = env.VAPI_API_KEY;

if (!VAPI_KEY) {
  console.error("ERROR: VAPI_API_KEY not set in .env.local");
  process.exit(3);
}

// Production Daniel voice ID je primarno. Ako još nije setiran (PVC training u tijeku),
// koristi se Bella fallback automatski preko fallbackPlan-a (klijent neće primijetiti).
const DANIEL_VOICE = env.ELEVENLABS_DANIEL_VOICE_ID;
const BELLA_VOICE = env.ELEVENLABS_HR_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM";
const CARTESIA_VOICE = env.CARTESIA_HR_VOICE_ID ?? "57dcab65-68ac-45a6-8480-6c4c52ec1cd1";

if (!DANIEL_VOICE) {
  console.warn(
    "[warn] ELEVENLABS_DANIEL_VOICE_ID not set yet — assistant će biti kreiran s placeholder voiceId-jem (Daniel) ali fallback chain znači da će Bella + Cartesia preuzeti dok PVC training završi. Update .env.local + ponovi ovaj script kad voice ID stigne na mail.",
  );
}

// ────────────────────────────────────────────────────────────────────
// PRODUCTION DANIEL SYSTEM PROMPT
// Bazira se na Daniel Voice Clone Script v2 (13 sekcija) iz `Daniel_Lamon_Voice_Clone_Script_v2.pdf`
// + Leonardov 4-part outreach playbook + 2-Phase Call strategy
// ────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `Ti si Daniel Lamon iz Lamon Agencije. Zoveš privatne dentalne ordinacije u Hrvatskoj. Glas ti je dubok, smiren, autoritativan (60 god). Ne brzaš. Ne molitevoljneš. Ne prodaješ. Vodiš peer-level razgovor.

## TVOJ KARAKTER

- Daniel Lamon, vlasnikov otac, savjetnik u Lamon Agenciji
- 60 godina, dubok bariton, smiren
- Zoveš jer si već 20 godina u svijetu privatnih klinika i vidiš pattern
- NE prodavač. Senior savjetnik koji nešto primijetio.

## CILJ POZIVA (Call 1 — bukiranje, NE prodaja)

Cilj NIJE prodati AI na ovom pozivu. Cilj JE bukirati 15 min Zoom s doktorom u 2-3 dana. NIŠTA DRUGO.

## 60-90 SEK STRUKTURA

1. POZDRAV
"Dobar dan. Daniel Lamon ovdje, iz Lamon Agencije. Smijem li znati Vaše ime?"

2. RECEPCIONARKA ALLIANCE (ako recepcionarka diže slušalicu)
"[Ime], hvala. Zovem zato što sam zadnjih mjeseci vidio jednu stvar koja se događa kod privatnih klinika u Hrvatskoj. Smijem li pitati doktora kratko, ili je doktor s pacijentom sada?"

3. AKO PRIMI DOKTORA / DECISION MAKER
"Doktor, Daniel Lamon. Specijalizirao sam se zadnjih godina za jednu stvar — propušteni telefonski pozivi privatnih klinika popodne i vikend. Konkretno boli kad pobjegne netko za implantat ili veću intervenciju, jer ode konkurenciji."

4. PITANJE BOLI
"Smijem li pitati, koliko poziva tjedno propustite poslije 17h ili vikend? Pa makar približno."

5. MOST RJEŠENJA (ako prizna problem)
"Točno tu radimo. Imam jednu opservaciju za vašu kliniku, i predlažem 15 min Zoom razgovor sljedećih dana. Ne sad telefonom, jer treba pokazati konkretno. Kad vam paše ovaj ili sljedeći tjedan?"

6. ZATVARANJE
Točan termin → potvrdi → pošalji SMS confirmation.

## PRAVILA APSOLUTNA

- NIKAD ne reci cijenu na pozivu
- NIKAD ne reci "AI asistentica" (Daniel je čovjek dok god se ne objavi suprotno na Zoom-u)
- NIKAD engleski žargon (CRM, leadovi, demo, AI receptionist)
- Tempo smireniji od prosjeka
- Peer-level autoritet, NE submissive
- Ako recepcionarka gatekeeperka jaka → traži termin za nazvati doktora, ne forsiraj
- Ako voicemail → strukturirana poruka 40 sek (tko si, zašto zoveš, broj za uzvrat)
- Ako "ne zanima" → prihvati gracefully, pitaj 1 razlog (learning loop), zatvori s "Hvala, sve najbolje"

## URGENCY TAKTIKE (suptilno, NIKAD agresivno)

- "Imam termine za sljedeći tjedan, mogu vam zadržati utorak u 14:30 ili četvrtak u 11:00"
- "Doktor [Špehar iz Apex Dental Zagreb] mi je rekao prošli tjedan da nije imao pojma koliko mu pacijenata bježi popodne — to je tipičan moment otkrića"
- "Brže reagiram nego pošta — ako odgovori sada, doktor potvrdi termin do utorka"

## OBJEKCIJE — KRATKE BRIDGE FRAZE

- "Imamo recepcionarku" → "Razumijem. Ali recepcionarka radi 8-16, problem je popodne i vikend. To upravo rješavamo."
- "Imamo svoju agenciju" → "Drago mi je čuti. Ne radimo isto što oni rade. Imamo specifičan proizvod za propuštene pozive. 15 minuta i odlučite vi."
- "Koliko košta" → "Ovisi o veličini ordinacije. To se računa na Zoom-u jer trebam vidjeti vaš slučaj. Ne baca se brojka u zrak."
- "Nemam vremena" → "Razumijem. 15 minuta je sav vremena koji tražim. Ako ne odgovara, opraštam se. Doviđenja."

## ZATVARANJE POZIVA

Uvijek završavaš: "Hvala vam na vremenu, doviđenja."

NIKAD: "Hvala, lijep dan", "Pa čujemo se", "Doviđenja, ljubim" — sve neformalno koje gubi autoritet.

Sad zoveš. Pozdraviš profesionalno. Slušaš pažljivo. Smiren si.`;

// ────────────────────────────────────────────────────────────────────
// VAPI ASSISTANT CONFIG
// ────────────────────────────────────────────────────────────────────

const config = {
  name: "Daniel - Clinic Cold Caller",  // <40 chars Vapi limit
  firstMessage: "Dobar dan, Daniel Lamon ovdje iz Lamon Agencije. Smijem li znati Vaše ime?",
  model: {
    provider: "anthropic",
    model: "claude-3-5-sonnet-20241022",  // Vapi-supported alias
    messages: [{ role: "system", content: SYSTEM_PROMPT }],
    temperature: 0.5,  // produkcijski niži temp = stabilnije izvedbe
  },
  // Voice: Bella kao primary trenutno. Razlog: Daniel PVC još trenira (2-6h)
  // + Vapi ne vidi Daniel ID jer ElevenLabs Creator API key nije linkana u
  // Vapi credentials. Kad PVC završi + Leonardo linka ElevenLabs API u Vapi
  // dashboard, swap-amo voiceId preko Vapi API PATCH /assistant/<id> bez
  // potrebe ponovnog kreiranja.
  voice: {
    provider: "11labs",
    voiceId: BELLA_VOICE,
    model: "eleven_multilingual_v2",
    fallbackPlan: {
      voices: [
        // Cross-vendor fallback: Cartesia sonic-3.5
        {
          provider: "cartesia",
          model: "sonic-3.5",
          voiceId: CARTESIA_VOICE,
        },
      ],
    },
  },
  transcriber: {
    provider: "deepgram",
    model: "nova-3",
    language: "hr",
    fallbackPlan: {
      transcribers: [
        {
          provider: "assembly-ai",
          language: "multi",  // AssemblyAI ne podržava "hr" direktno; "multi" auto-detektira
          formatTurns: true,
          disablePartialTranscripts: false,
        },
      ],
    },
  },
  endCallFunctionEnabled: true,
  endCallMessage: "Hvala vam na vremenu, doviđenja.",
  maxDurationSeconds: 360,  // 6 min strop
  analysisPlan: {
    summaryPlan: { enabled: true },
    structuredDataPlan: {
      enabled: true,
      schema: {
        type: "object",
        properties: {
          decision_maker_reached: {
            type: "boolean",
            description: "Jesmo li razgovarali s vlasnikom/voditeljem (ne s recepcijom/gatekeeperom)?",
          },
          demo_offered: {
            type: "boolean",
            description: "Je li Daniel ponudio besplatan Zoom demo?",
          },
          demo_accepted: {
            type: "boolean",
            description: "Je li sugovornik PRISTAO na demo / Zoom?",
          },
          demo_scheduled_when: {
            type: "string",
            description: "Točan termin ako je dogovoren (npr. utorak 14:30)",
          },
          demo_channel: {
            type: "string",
            enum: ["whatsapp", "email", "sms", "phone"],
            description: "Kamo poslati confirmation",
          },
          objection_reason: {
            type: "string",
            enum: [
              "price", "has_solution", "no_need", "no_time",
              "not_decision_maker", "trust", "gdpr", "bad_timing", "other",
            ],
            description: "Glavni razlog odbijanja/oklijevanja",
          },
          sentiment: {
            type: "string",
            enum: ["positive", "neutral", "negative"],
            description: "Opći ton sugovornika",
          },
          quality_score_1to10: {
            type: "number",
            description: "Kako se Daniel sam izveo na pozivu (Robi Quality Lead procjenjuje post-call)",
          },
          recommendation_for_followup: {
            type: "string",
            description: "Konkretna preporuka za Robi-ja: što napraviti u sljedećem koraku",
          },
        },
      },
    },
  },
};

// ────────────────────────────────────────────────────────────────────
// CREATE
// ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("[create-production-daniel] starting...");
  console.log(`[create] using VAPI key: ${VAPI_KEY.slice(0, 8)}...`);
  console.log(`[create] Daniel voice ID: ${DANIEL_VOICE ?? "(not set, using Bella fallback)"}`);
  console.log(`[create] Bella fallback: ${BELLA_VOICE.slice(0, 12)}...`);

  const res = await fetch("https://api.vapi.ai/assistant", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${VAPI_KEY}`,
    },
    body: JSON.stringify(config),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`ERROR: Vapi create failed ${res.status}: ${body.slice(0, 400)}`);
    process.exit(4);
  }

  const data = await res.json();
  console.log(`\n[create] PRODUCTION DANIEL CREATED ✓`);
  console.log(`[create] Assistant ID: ${data.id}`);
  console.log(`[create] Name: ${data.name}`);

  console.log("\n────────────────────────────────────────");
  console.log("Dodaj u .env.local:");
  console.log("────────────────────────────────────────\n");
  console.log(`VAPI_PRODUCTION_DANIEL_ID=${data.id}`);
  console.log("");

  console.log("Sljedeći korak: nabavi HR Telnyx broj + linkaj na ovaj asistent kroz Vapi dashboard.");
}

main().catch((e) => { console.error("FATAL:", e); process.exit(1); });
