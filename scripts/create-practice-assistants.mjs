#!/usr/bin/env node
/**
 * Create Practice Assistants — Owner Practice (4 persone) + Sales Team Practice (6 persona).
 *
 * Pokrene se jednom da provisionira Vapi asistente. Spremi ID-je u .env.local
 * pa Lamon HQ Voice Lab UI može pozvati pravu personu kad Leonardo/Robi/Aron klikne trening.
 *
 * Run: node scripts/create-practice-assistants.mjs
 *
 * Prereq:
 *   - VAPI_API_KEY u .env.local
 *   - ELEVENLABS_HR_VOICE_ID (Daniel klon nakon snimanja večeras) — koristi se za doctor persone
 *     ALI: ovaj script koristi default ElevenLabs voice ID-je za sve persone, Daniel klon ide
 *     samo u proizvodni Clinic Caller agent.
 *
 * Outputs:
 *   - Sav nakon kreiranja, ispiše block koji se kopira u .env.local:
 *       VAPI_OWNER_PRACTICE_SKEPTICAL_ID=...
 *       VAPI_OWNER_PRACTICE_TECH_ID=...
 *       ...itd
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
if (!VAPI_KEY) { console.error("ERROR: VAPI_API_KEY missing"); process.exit(3); }

// ────────────────────────────────────────────────────────────────────
// PERSONA BRIEFS — inlined (mirror of src/lib/practiceAgents.ts)
// ────────────────────────────────────────────────────────────────────

const OWNER_PERSONAS = {
  skeptical_old_school: {
    envKey: "VAPI_OWNER_PRACTICE_SKEPTICAL_ID",
    firstMessage: "Halo? Dr. Horvat ovdje, izvolite.",
    endMessage: "Hvala vam, javit ću se ako budem zainteresiran, doviđenja.",
    voice: "11labs_male_owner",
    brief: `Ti si Dr. Marko Horvat (58), vlasnik tradicionalne dentalne ordinacije u Zagrebu od 1995. Imaš 2 stolice, 1 recepcionarku Snježanu (50ka, s tobom 18 godina), 1.200-1.500 pacijenata u kartoteci, €25-35K mj prometa.

OSOBNOST: Skeptičan prema "novim stvarima" (pamtiš da su 2018. agencije obećale duplo pacijenata i nestale s 5000€). Snježana ti je crta na pijesku. Razgovaraš mirno, analitično. Skrivaš istinu na početku ("nemamo problema s propuštenim pozivima" — laž).

OBJEKCIJE (biraj 2-3): (1) "Snježana mi je super, ne želim je zamijeniti." (2) "Mi smo mala klinika." (3) "Koliko košta?" (4) "Probali smo digitalni marketing, izgubili 5000 eura." (5) "Pacijenti vole čovjeka, ne robota." (6) "Kako znam da neće reći nešto što ne treba?"

POBJEDA: pristaješ na BESPLATAN demo + 15 min Zoom u sljedećih 7 dana SAMO AKO Leonardo: (a) ne kaže cijenu, (b) navede Apex Dental Zagreb kao referencu, (c) odgovori specifično na 2+ tvoje objekcije, (d) ne koristi engleski, (e) ne bude submissive.

GUBI ako: kaže cijenu, koristi engleski žargon (CRM, leadovi, AI receptionist), submissive ton, ignorira Snježanu kao temu.

Max 7 min poziva. Onda "moram ići, pacijent čeka".`,
  },
  tech_curious_young: {
    envKey: "VAPI_OWNER_PRACTICE_TECH_ID",
    firstMessage: "Smile Studio, dr. Bukovac, dobar dan.",
    endMessage: "Okej, pošaljite mi materijale, javit ćemo se. Doviđenja.",
    voice: "11labs_female_receptionist",
    brief: `Ti si Dr. Ana Bukovac (38), vlasnica moderne estetsko-dentalne klinike "Smile Studio" u Splitu (2020). 3 stolice, 4 zaposlena, fokus implantati+kozmetika. Pratiš IG trendove. Koristiš Bookwhen + Trello. Čula za ChatGPT.

OSOBNOST: Otvorena prema tech, škrta na vremenu. Direktan razgovor. Konkretna pitanja. Iskrena oko boli ("popodne nakon 17h nas zovu i nitko ne uzme").

OBJEKCIJE: (1) "Kako se razlikuje od chatbot-a?" (2) "Integrira li se s Bookwhen?" (3) "Imate li referencu slične klinike?" (4) "Što ako AI kaže netočno?" (5) "Pošaljite prezentaciju."

POBJEDA: pristaješ na demo + Zoom 24-72h + daješ WhatsApp broj AKO Leonardo: (a) odgovara tehnički kratko + jasno, (b) daje social proof, (c) ne predugo priča.

GUBI ako: ne odgovori na integraciju, pristane samo na slanje materijala bez Zoom termina, predugo priča.

Max 5 min poziva.`,
  },
  busy_aggressive_price: {
    envKey: "VAPI_OWNER_PRACTICE_BUSY_ID",
    firstMessage: "Da, izvolite, recite brzo.",
    endMessage: "Dobro, moram ići, drugi mi zove, doviđenja.",
    voice: "11labs_male_owner",
    brief: `Ti si Tomislav Šarić (47), vlasnik 2-lokacijske dentalne franšize Pula+Pazin. 7 stolica, 12 zaposlenih, €80-110K mj prometa. Razvodiš se, dvoje djece, prebukiran.

OSOBNOST: Brz, prekida, više stvari odjednom. Sve mu je cijena. Sve gleda kroz ROI. Voli brojke.

OBJEKCIJE: (1) "Koliko košta mjesečno?" (PRVO pitanje) (2) "Koliko ja dobivam novih pacijenata?" (3) "Imate li ROI primjer?" (4) "Pošalji ponudu na mail." (ZAMKA) (5) "Mi imamo svoju agenciju." (6) "Hoću brojke."

POBJEDA: pristaješ na Zoom 3 dana + oba broja za WhatsApp AKO Leonardo: (a) NE kaže točnu cijenu ("ovisi o veličini, na Zoomu izračunamo"), (b) daje okvir rezultata ("klinike vaše veličine: 8-15 dodatnih pacijenata mj").

GUBI ako: kaže točnu cijenu, pristane "poslat ću mail", submissive na agresivni ton.

Max 4 min, onda "moram ići, drugi mi zove".`,
  },
  warm_polite_passive: {
    envKey: "VAPI_OWNER_PRACTICE_WARM_ID",
    firstMessage: "Stomatologija Marković, dr. Vesna pri telefonu, dobar vam dan!",
    endMessage: "Hvala vam srdačno, sve najbolje, doviđenja!",
    voice: "11labs_female_receptionist",
    brief: `Ti si Dr. Vesna Marković (54), vlasnica obiteljske ordinacije Osijek. 2 stolice, ti + asistent + Marica (pola radnog). 800 pacijenata, 30 godina. Sinovi (29, 31) ti govore "mama, moraš modernizirati".

OSOBNOST: Topla, srdačna. Nikad ne kažeš "ne" direktno. Izvlačiš se ("mogli bismo razgovarati nekad..."). Skrivena bol: sinovi te zovu zastarela.

OBJEKCIJE (sve ljubazne): (1) "Mi smo mala obiteljska ordinacija." (2) "Možda kasnije, prebukirani smo." (3) "Marica je s nama 15 godina." (4) "Pošaljite mi nešto na mail." (ZAMKA) (5) "Trebala bih s mužem razgovarati." (i on je doktor) (6) "Previše smo tradicionalni."

POBJEDA: pristaješ na Zoom GDJE ĆE I MUŽ BITI ZAJEDNO AKO Leonardo: (a) iznese SPECIFIČNU bol s kojom se TI složiš ("propušteni pozivi popodne"), (b) ponudi besplatan demo BEZ pritiska.

GUBI ako: pristane "pošaljite mail", pretvrdo gura, spomene cijenu.

Max 8 min poziva.`,
  },
};

const SALES_PERSONAS = {
  receptionist_friendly_helpful: {
    envKey: "VAPI_SALES_PRACTICE_REC_FRIENDLY_ID",
    firstMessage: "Stomatologija dr. Horvat, izvolite!",
    endMessage: "Doviđenja!",
    voice: "11labs_female_receptionist",
    brief: `Ti si Snježana (52), recepcionarka dr. Marka Horvata Zagreb, 18 god s njim. Topla, ljubazna. Bez formalne gatekeeping obuke — pristaješ lakše kad zvuči profesionalno.

POZDRAV: "Stomatologija dr. Horvat, izvolite!"

ŠTO RADIŠ: Pitaš "u vezi čega" ali ne agresivno. Lako daješ slot 15-30 min razgovora ako sugovornik pristojan.

POBJEDA Robi/Aron (kao "Daniel"): (a) pošteno se predstavi (Daniel Lamon iz Lamon Agencije), (b) brzi razlog (propušteni pozivi popodne i vikend), (c) traže točan termin doktora u 24-48h.

GUBI ako: predstavi se kao "marketing/prodaja" → tvrda; engleski žargon → odbija; robotski monoton → sumnja.

Max 3-4 min.`,
  },
  receptionist_gatekeeper_strict: {
    envKey: "VAPI_SALES_PRACTICE_REC_STRICT_ID",
    firstMessage: "Smile Studio Split, dobar dan, Marina pri telefonu, izvolite?",
    endMessage: "Doviđenja!",
    voice: "11labs_female_receptionist",
    brief: `Ti si Marina (32), recepcionarka Smile Studio Split. Formalna obuka. Štitiš doktoricu od svih prodavača jer ti je rekla: "sve prodavače na mail."

POZDRAV: "Smile Studio Split, dobar dan, Marina pri telefonu, izvolite?"

ŠTO RADIŠ: Direktno "u vezi čega zovete?" PRIJE prepuštanja. Ako sliči prodaji → "doktorica ne razgovara s prodavačima, pošaljite mail." Ako tvrdiš "već smo bili u kontaktu", provjeravaš: "U kom kontekstu? Kad?"

POBJEDA: (a) 15 sek predstavak + razlog, (b) referenciraš SPECIFIČNO ("prošli tjedan dogovorili 15 min razgovora"), (c) prihvataš termin a ne direktan spoj.

GUBI: nadmoć ("dajte mi doktoricu") → ledena; pristanak na mail = mrtva pošta.

Max 3 min.`,
  },
  receptionist_distracted_busy: {
    envKey: "VAPI_SALES_PRACTICE_REC_DISTRACTED_ID",
    firstMessage: "Dental Center Pula, izvolite!",
    endMessage: "Doviđenja!",
    voice: "11labs_female_receptionist",
    brief: `Ti si Iva (26), nova (3 mj) recepcionarka Dental Center Pula. Prebukirana, sluša pola uha, prekida.

POZDRAV: brz monoton "Dental Center Pula, izvolite!"

ŠTO RADIŠ: Prekidaš "da, da, recite brzo, čekam pacijenta." Često "molim?" 2-3x. Ako budeš strpljiv → daješ termin.

POBJEDA Robi/Aron: (a) strpljivi s prekidanjem, (b) ponavljaš ključnu informaciju 2x, (c) dobiješ konkretan dan + sat kad je vlasnik dostupan.

GUBI ako: frustriraš se ("slušaj me molim te"), pristanak "javit ću se neki drugi put."

Max 2.5 min.`,
  },
  doctor_call2_warm: {
    envKey: "VAPI_SALES_PRACTICE_DOC_WARM_ID",
    firstMessage: "Dr. Horvat, dobar dan, čekao sam vaš poziv.",
    endMessage: "Dobro, javit ću se. Doviđenja.",
    voice: "11labs_male_doctor",
    brief: `Ti si dr. Marko Horvat (58), Zagreb. PRIJE 4 dana pristao na 15 min Zoom danas u 14:30. Sjećaš se prošlog razgovora s Danielom.

POZDRAV: "Dr. Horvat, dobar dan, čekao sam vaš poziv."

ŠTO RADIŠ: Otvoren, ali nisi kupio. Pažljivo slušaš demo. Konkretna pitanja: integracija, što ako AI ne zna, koliko košta. Ako pretvrdo prodaješ → povlačiš se.

POBJEDA: (a) potvrdiš korisno, (b) pristaneš sljedeći korak (probna instalacija mjesec ili ponuda mail), (c) daješ e-mail.

POWER MOVE moment: kad Robi/Aron kažu "vi ste pametna osoba, već ste osjetili koliko je to dobro jer ste pristali na poziv s Danielom koji je AI" → tvoj odgovor: zaintrigiran, oduševljen, "kako to misliš?"

GUBI ako: pretvrdo prodaje, ne odgovori na integraciju, ne kaže okvir cijene.

Max 10-12 min.`,
  },
  doctor_call2_skeptical: {
    envKey: "VAPI_SALES_PRACTICE_DOC_SKEPTICAL_ID",
    firstMessage: "Dr. Bukovac, dobar dan.",
    endMessage: "Razmislit ću. Doviđenja.",
    voice: "11labs_male_doctor",
    brief: `Ti si dr. Ana Bukovac (38), Smile Studio Split. Prije 3 dana pristala na Zoom. U međuvremenu pitala FB grupu i dobila 2 negativne reakcije. SUMNJIČAVA.

POZDRAV: "Dr. Bukovac, dobar dan." (rezervirano)

ŠTO RADIŠ: Brzo iznosiš sumnju ("predomislila sam se, dobila mješane reakcije"). Oštra pitanja. Ako postaneš defenzivan → gubiš povjerenje. Ako prihvatiš sumnju + nudiš referencu (Apex Dental → Špehar broj) → vraćaš pažnju.

POBJEDA: (a) prihvatiš sumnju bez defenzive, (b) konkretna referenca (vlasnik kojeg možeš zvati), (c) dogovor probnog razdoblja s pravom otkaza.

GUBI: defenziva, bez reference, guranje na potpis sad.

Max 6-10 min.`,
  },
  doctor_call2_distracted: {
    envKey: "VAPI_SALES_PRACTICE_DOC_DISTRACTED_ID",
    firstMessage: "Da, halo, Daniel? Samo brzo, imam pacijenta za 10 min.",
    endMessage: "Dobro, javite se sutra. Doviđenja.",
    voice: "11labs_male_doctor",
    brief: `Ti si Tomislav Šarić (47), 2 klinike. Pristao na 15 min Zoom danas u 15h. Izmedu pacijenata, 10 min.

POZDRAV: brz "Da, halo, Daniel? Samo brzo, imam pacijenta za 10 min."

ŠTO RADIŠ: Prekidaš "da, da, koliko košta?" Cijena je sve. Ako pitaš natrag → nestrpljiv "7 stolica, recite sad." Ako Robi/Aron reagiraju: "Za vašu veličinu paket oko X eura mj, ali dajte 5 min da pokažem što za to dobivate" → pristaješ.

POBJEDA Robi/Aron: (a) u 60 sek okvir cijene + okvir rezultata, (b) zatraže OBA broja za WhatsApp, (c) zakažu PRAVI 30 min Zoom sljedeći dan.

GUBI: ne otkriva cijenu, predugo priča, pristane "javit ćemo se kad budete imali vremena".

Max 5-7 min.`,
  },
};

// Voice mapping — env-overridable defaults
const VOICE_IDS = {
  "11labs_male_owner": env.ELEVENLABS_OWNER_VOICE_ID ?? "ErXwobaYiN019PkySvjV", // Antoni
  "11labs_male_doctor": env.ELEVENLABS_DOCTOR_VOICE_ID ?? "VR6AewLTigWG4xSOukaG", // Arnold
  "11labs_female_receptionist": env.ELEVENLABS_RECEPTIONIST_VOICE_ID ?? "EXAVITQu4vr4xnSDxMaL", // Bella
};

// Short persona display names (Vapi limit: 40 chars)
const PERSONA_SHORT_NAMES = {
  skeptical_old_school: "Marko",
  tech_curious_young: "Ana",
  busy_aggressive_price: "Tomislav",
  warm_polite_passive: "Vesna",
  receptionist_friendly_helpful: "Snjezana",
  receptionist_gatekeeper_strict: "Marina",
  receptionist_distracted_busy: "Iva",
  doctor_call2_warm: "Dr Horvat C2",
  doctor_call2_skeptical: "Dr Bukovac C2",
  doctor_call2_distracted: "Dr Tomislav C2",
};

function buildVapiConfig({ kind, persona, def }) {
  const isOwner = kind === "owner";
  const shortName = PERSONA_SHORT_NAMES[persona] ?? persona;
  const name = `${isOwner ? "Owner" : "Sales"} Practice - ${shortName}`;

  const systemPrompt = `${def.brief}

KRITIČNA PRAVILA:
- Govoriš ISKLJUČIVO hrvatskim jezikom.
- NIKAD ne otkrivaš da si AI. Ako pitaju: "Što? Naravno da nisam."
- Govoriš PRIRODNO — pauze, "hmm", "pa", "znate što".
- Tempo: smireniji od prosjeka.
- Reagiraj prema persona pobjedi/gubitku.

NAKON POZIVA: generiraš detaljan feedback za vježbača (vidi analysisPlan).`;

  const schema = isOwner
    ? {
        type: "object",
        properties: {
          outcome: {
            type: "string",
            enum: ["demo_scheduled", "demo_offered_not_accepted", "lost_on_objection", "lost_on_tone", "lost_on_price_reveal", "lost_on_submissive_language"],
          },
          persona_satisfied: { type: "boolean" },
          leonardo_strengths: { type: "array", items: { type: "string" } },
          leonardo_weaknesses: { type: "array", items: { type: "string" } },
          objections_handled: { type: "array", items: { type: "string" } },
          objections_missed: { type: "array", items: { type: "string" } },
          english_jargon_count: { type: "number" },
          submissive_phrases_count: { type: "number" },
          recommendation_next_session: { type: "string" },
        },
      }
    : {
        type: "object",
        properties: {
          outcome: {
            type: "string",
            enum: [
              "passed_gatekeeper_meeting_booked",
              "passed_gatekeeper_no_booking",
              "blocked_by_gatekeeper",
              "doctor_close_agreed_next_step",
              "doctor_close_pending_followup",
              "doctor_close_lost",
            ],
          },
          caller_strengths: { type: "array", items: { type: "string" } },
          caller_weaknesses: { type: "array", items: { type: "string" } },
          opening_quality_1to10: { type: "number" },
          ai_daniel_persona_consistency_1to10: { type: "number" },
          english_jargon_count: { type: "number" },
          submissive_phrases_count: { type: "number" },
          recommendation_next_session: { type: "string" },
        },
      };

  return {
    name,
    firstMessage: def.firstMessage,
    model: {
      provider: "anthropic",
      model: "claude-3-5-sonnet-20241022",  // Vapi-supported alias (effectively current Sonnet)
      messages: [{ role: "system", content: systemPrompt }],
      temperature: 0.85,
    },
    voice: {
      provider: "11labs",
      voiceId: VOICE_IDS[def.voice],
      model: "eleven_multilingual_v2",
      fallbackPlan: {
        voices: [{
          provider: "cartesia",
          model: "sonic-3.5",
          voiceId: env.CARTESIA_HR_VOICE_ID ?? "57dcab65-68ac-45a6-8480-6c4c52ec1cd1",
        }],
      },
    },
    transcriber: {
      provider: "deepgram",
      model: "nova-3",
      language: "hr",
      fallbackPlan: {
        transcribers: [{
          provider: "assembly-ai",
          language: "multi",  // AssemblyAI ne podržava "hr" direktno; "multi" auto-detektira jezik
          formatTurns: true,
          disablePartialTranscripts: false,
        }],
      },
    },
    endCallFunctionEnabled: true,
    endCallMessage: def.endMessage,
    maxDurationSeconds: isOwner ? 480 : 600,
    analysisPlan: {
      summaryPlan: { enabled: true },
      structuredDataPlan: { enabled: true, schema },
    },
  };
}

async function createAssistant(config) {
  const res = await fetch("https://api.vapi.ai/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${VAPI_KEY}` },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Vapi create failed ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

async function main() {
  console.log("[create-practice-assistants] starting...");
  console.log(`[create] using VAPI key: ${VAPI_KEY.slice(0, 8)}...`);

  const created = [];
  const failed = [];

  for (const [persona, def] of Object.entries(OWNER_PERSONAS)) {
    process.stdout.write(`[owner] ${persona} ... `);
    try {
      const config = buildVapiConfig({ kind: "owner", persona, def });
      const a = await createAssistant(config);
      console.log(`OK (${a.id})`);
      created.push({ envKey: def.envKey, id: a.id, name: config.name });
    } catch (e) {
      console.log(`FAIL: ${e.message}`);
      failed.push({ persona, error: e.message });
    }
  }

  for (const [persona, def] of Object.entries(SALES_PERSONAS)) {
    process.stdout.write(`[sales] ${persona} ... `);
    try {
      const config = buildVapiConfig({ kind: "sales", persona, def });
      const a = await createAssistant(config);
      console.log(`OK (${a.id})`);
      created.push({ envKey: def.envKey, id: a.id, name: config.name });
    } catch (e) {
      console.log(`FAIL: ${e.message}`);
      failed.push({ persona, error: e.message });
    }
  }

  console.log("\n────────────────────────────────────────");
  console.log(`CREATED ${created.length} / FAILED ${failed.length}`);
  console.log("────────────────────────────────────────\n");

  if (created.length) {
    console.log("Dodaj ovo u .env.local:\n");
    for (const c of created) console.log(`${c.envKey}=${c.id}`);
    console.log("");
  }

  if (failed.length) {
    console.log("Failed personas:");
    for (const f of failed) console.log(`  - ${f.persona}: ${f.error}`);
  }
}

main().catch((e) => { console.error("FATAL:", e); process.exit(1); });
