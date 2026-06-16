/**
 * Riva QA — voice-agent health auditor.
 *
 * The voice-equivalent of the Audit Lab (which QAs text drafts). This audits
 * the LIVE ElevenLabs ConvAI agent CONFIG + AUDIO so we catch demo-killing
 * regressions BEFORE a client does. Built 2026-06-13 after the standalone
 * auditor (Downloads/daniel_voice_test/riva_auditor.mjs) caught:
 *
 *   1. WORD-EATING: phoneme rules in the pronunciation dictionary DELETE words
 *      on eleven_multilingual_v2 ("prvi pregled je besplatan" -> "prvi je
 *      besplatan"). Detected via differential TTS+STT: synthesize WITH the dict
 *      and WITHOUT it, read both back via Scribe STT, flag any expected word
 *      present without-dict but gone with-dict.
 *   2. NO end_call TOOL: agent literally cannot hang up -> call runs to the
 *      10-min cap and leaks English filler.
 *   3. disable_first_message_interruptions=false -> Riva stops mid-greeting.
 *
 * API keys come from env (never hardcode). Agent IDs are not secret and live
 * here as config. Conversation-simulation (logic) QA is a heavier/slower layer
 * kept out of the nightly serverless path for now.
 */

// ─── Agent registry ────────────────────────────────────────────────────────
export interface RivaAgent {
  key: string; // stable slug for the DB row
  name: string;
  agentId: string;
  apiKey: string; // resolved from env at module load
  note?: string;
}

const RIVA_KEY = process.env.ELEVENLABS_RIVA_KEY ?? "";
const BDENT_KEY = process.env.ELEVENLABS_BDENT_KEY ?? "";

export const RIVA_AGENTS: RivaAgent[] = [
  { key: "dentorium", name: "Dentorium", agentId: "agent_3701ktr99bsyfs2a8npkd1eszncv", apiKey: RIVA_KEY, note: "Dr. Žgombić" },
  { key: "mostarac", name: "Mostarac", agentId: "agent_9201kts2qa80ebpafk9rjxwfktbw", apiKey: RIVA_KEY, note: "Berislav Mostarac" },
  { key: "batinic", name: "Batinić", agentId: "agent_7301ktxnq91hf3f8crcb5hb3b1pp", apiKey: RIVA_KEY, note: "Višnja Batinić" },
  { key: "bdent", name: "B.DENT", agentId: "agent_0401ktpjpv9xf9h9vxmt9c7v6gm6", apiKey: BDENT_KEY, note: "Andrea Burazin Kurti" },
];

export function getAgent(key: string): RivaAgent | undefined {
  return RIVA_AGENTS.find((a) => a.key === key);
}

// ─── Types ───────────────────────────────────────────────────────────────
export type CheckLevel = "ok" | "warn" | "crit" | "info";
export interface ConfigCheck {
  id: string;
  level: CheckLevel;
  msg: string;
}
export type RivaStatus = "clean" | "warn" | "fail" | "error";

export interface RivaConfigResult {
  model: string | null;
  voiceId: string | null;
  dictId: string | null;
  dictVersion: string | null;
  phonemeCount: number;
  multiWordPhonemes: string[];
  hasEndCall: boolean;
  disableFirstMsgInterruptions: boolean | null;
  asrKeywords: number;
  firstMessage: string;
  checks: ConfigCheck[];
}

export interface AudioPhraseResult {
  text: string;
  eaten: string[];
  heardWithDict?: string;
  error?: string;
}
export interface RivaAudioResult {
  skipped?: string;
  phrases: AudioPhraseResult[];
  eatenWords: string[];
}

export interface RivaAuditResult {
  agentKey: string;
  agentName: string;
  agentResolvedName?: string;
  ranAt: string;
  status: RivaStatus;
  eatenWords: string[];
  config: RivaConfigResult | null;
  audio: RivaAudioResult | null;
  issues: string[]; // human-readable headline issues
  error?: string;
}

const EL = "https://api.elevenlabs.io";

// Real clinic-flow sentences that exercise the dangerous dictionary graphemes.
// `expect` = words the dictionary is known to eat; differential test proves it.
const DANGER_PHRASES: Array<{ text: string; expect: string[] }> = [
  { text: "Prvi pregled je kod nas besplatan.", expect: ["prvi", "pregled", "besplatan"] },
  { text: "Naručit ću vas na prvi pregled u devet.", expect: ["prvi", "pregled", "devet"] },
  { text: "Imamo slobodan termin trinaestog i sedamnaestog.", expect: ["termin", "trinaestog", "sedamnaestog"] },
  { text: "Recite mi molim vaše ime i prezime.", expect: ["recite", "ime", "prezime"] },
  { text: "Ukupno to dođe šezdeset devet eura.", expect: ["šezdeset", "devet", "eura"] },
  { text: "Doviđenja, vidimo se na pregledu.", expect: ["doviđenja", "pregledu"] },
];

// ─── HTTP helpers ──────────────────────────────────────────────────────────
async function getAgentConfig(agent: RivaAgent): Promise<Record<string, unknown>> {
  const r = await fetch(`${EL}/v1/convai/agents/${agent.agentId}`, {
    headers: { "xi-api-key": agent.apiKey },
  });
  if (!r.ok) throw new Error(`GET agent ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return (await r.json()) as Record<string, unknown>;
}

async function downloadDictPhonemes(
  apiKey: string,
  dictId: string,
  versionId: string | null,
): Promise<{ ver: string; phoneme: string[]; alias: string[] }> {
  let ver = versionId;
  if (!ver) {
    const meta = (await (
      await fetch(`${EL}/v1/pronunciation-dictionaries/${dictId}`, { headers: { "xi-api-key": apiKey } })
    ).json()) as { latest_version_id?: string };
    ver = meta.latest_version_id ?? "";
  }
  const pls = await (
    await fetch(`${EL}/v1/pronunciation-dictionaries/${dictId}/${ver}/download`, {
      headers: { "xi-api-key": apiKey },
    })
  ).text();
  const lexemes = pls.match(/<lexeme>[\s\S]*?<\/lexeme>/gi) ?? [];
  const phoneme: string[] = [];
  const alias: string[] = [];
  for (const lx of lexemes) {
    const g = (lx.match(/<grapheme>([\s\S]*?)<\/grapheme>/i) ?? [])[1]?.trim() ?? "?";
    if (/<phoneme/i.test(lx)) phoneme.push(g);
    else if (/<alias>/i.test(lx)) alias.push(g);
  }
  return { ver: ver ?? "", phoneme, alias };
}

interface DictLocator {
  pronunciation_dictionary_id: string;
  version_id?: string;
}

async function tts(
  agent: RivaAgent,
  voice: string,
  model: string,
  text: string,
  dict: DictLocator | null,
): Promise<ArrayBuffer> {
  const body: Record<string, unknown> = {
    text,
    model_id: model,
    voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0, use_speaker_boost: true },
  };
  if (dict) body.pronunciation_dictionary_locators = [dict];
  const r = await fetch(`${EL}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": agent.apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}`);
  return r.arrayBuffer();
}

async function stt(apiKey: string, buf: ArrayBuffer): Promise<string> {
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "audio/mpeg" }), "a.mp3");
  fd.append("model_id", "scribe_v1");
  fd.append("language_code", "hrv");
  const r = await fetch(`${EL}/v1/speech-to-text`, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: fd,
  });
  if (!r.ok) throw new Error(`STT ${r.status}`);
  const d = (await r.json()) as { text?: string };
  return d.text ?? "";
}

function wordsMissing(text: string, expect: string[]): string[] {
  const norm = " " + text.toLowerCase().replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ") + " ";
  return expect.filter((w) => !norm.includes(" " + w.toLowerCase() + " "));
}

// ─── Layer A: config audit ───────────────────────────────────────────────
export async function auditAgentConfig(
  agent: RivaAgent,
  data: Record<string, unknown>,
): Promise<RivaConfigResult> {
  const cc = (data.conversation_config ?? {}) as Record<string, unknown>;
  const tts = (cc.tts ?? {}) as Record<string, unknown>;
  const ag = (cc.agent ?? {}) as Record<string, unknown>;
  const turn = (cc.turn ?? {}) as Record<string, unknown>;
  const asr = (cc.asr ?? {}) as Record<string, unknown>;
  const promptObj = (ag.prompt ?? {}) as Record<string, unknown>;

  const checks: ConfigCheck[] = [];
  const add = (id: string, level: CheckLevel, msg: string) => checks.push({ id, level, msg });

  const model = (tts.model_id as string) ?? null;
  add("model", "info", `model_id = ${model}`);

  // dict + word-eating risk
  const locators = (tts.pronunciation_dictionary_locators as DictLocator[]) ?? [];
  const loc = locators[0] ?? null;
  let phonemeCount = 0;
  let multiWord: string[] = [];
  let dictId: string | null = null;
  let dictVersion: string | null = null;
  if (loc) {
    dictId = loc.pronunciation_dictionary_id;
    dictVersion = loc.version_id ?? null;
    const d = await downloadDictPhonemes(agent.apiKey, loc.pronunciation_dictionary_id, loc.version_id ?? null);
    phonemeCount = d.phoneme.length;
    multiWord = d.phoneme.filter((g) => /\s/.test(g));
    if (model === "eleven_multilingual_v2" && phonemeCount > 0) {
      add("dict", "crit", `multilingual_v2 + ${phonemeCount} phoneme pravila = rizik jedenja riječi (najopasnija: ${multiWord.join(", ") || "n/a"})`);
    } else {
      add("dict", "ok", `rječnik čist (phoneme ${phonemeCount}, alias ${d.alias.length})`);
    }
  } else {
    add("dict", "ok", "nema rječnika izgovora");
  }

  // disable_first_message_interruptions (correct path: agent.*)
  const dfmi = (ag.disable_first_message_interruptions as boolean | undefined) ??
    (turn.disable_first_message_interruptions as boolean | undefined) ?? null;
  if (dfmi === true) add("first_msg_interrupt", "ok", "ne staje usred prve rečenice");
  else add("first_msg_interrupt", "warn", `disable_first_message_interruptions = ${dfmi} -> može stati usred prve rečenice`);

  // end_call tool — STRUCTURAL check
  const biEndCall = (promptObj.built_in_tools as Record<string, unknown> | undefined)?.end_call;
  const toolsArr = (promptObj.tools as Array<{ name?: string }> | undefined) ?? [];
  const hasEndCall = !!biEndCall || toolsArr.some((t) => t?.name === "end_call");
  const silenceTo = turn.silence_end_call_timeout as number | undefined;
  if (hasEndCall) add("end_call", "ok", "end_call alat konfiguriran");
  else if (silenceTo === -1 || silenceTo == null)
    add("end_call", "crit", "NEMA end_call alata ni silence-timeouta -> Riva nikad sama ne prekida poziv");
  else add("end_call", "warn", `nema end_call alata (oslanja se na silence_end_call_timeout=${silenceTo}s)`);

  // ASR keywords
  const kw = ((asr.keywords as unknown[]) ?? []).length;
  if (kw === 0) add("asr_keywords", "warn", "nema ASR keywords");
  else add("asr_keywords", "ok", `ASR keywords: ${kw}`);

  return {
    model,
    voiceId: (tts.voice_id as string) ?? null,
    dictId,
    dictVersion,
    phonemeCount,
    multiWordPhonemes: multiWord,
    hasEndCall,
    disableFirstMsgInterruptions: dfmi,
    asrKeywords: kw,
    firstMessage: (ag.first_message as string) ?? "",
    checks,
  };
}

// ─── Layer C: audio word-eating differential ──────────────────────────────
export async function auditAgentAudio(agent: RivaAgent, cfg: RivaConfigResult): Promise<RivaAudioResult> {
  if (!cfg.dictId || !cfg.voiceId || !cfg.model) return { skipped: "nema rječnika/glasa", phrases: [], eatenWords: [] };
  const dict: DictLocator = { pronunciation_dictionary_id: cfg.dictId, version_id: cfg.dictVersion ?? undefined };
  const phrases: AudioPhraseResult[] = [];
  for (const p of DANGER_PHRASES) {
    try {
      const [withBuf, noBuf] = await Promise.all([
        tts(agent, cfg.voiceId, cfg.model, p.text, dict),
        tts(agent, cfg.voiceId, cfg.model, p.text, null),
      ]);
      const [withTxt, noTxt] = await Promise.all([stt(agent.apiKey, withBuf), stt(agent.apiKey, noBuf)]);
      const mWith = wordsMissing(withTxt, p.expect);
      const mNo = wordsMissing(noTxt, p.expect);
      const eaten = mWith.filter((w) => !mNo.includes(w));
      phrases.push({ text: p.text, eaten, heardWithDict: eaten.length ? withTxt : undefined });
    } catch (e) {
      phrases.push({ text: p.text, eaten: [], error: e instanceof Error ? e.message : "unknown" });
    }
  }
  const eatenWords = [...new Set(phrases.flatMap((r) => r.eaten))];
  return { phrases, eatenWords };
}

// ─── Combiner ──────────────────────────────────────────────────────────────
export async function auditAgent(agent: RivaAgent): Promise<RivaAuditResult> {
  const ranAt = new Date().toISOString();
  if (!agent.apiKey) {
    return { agentKey: agent.key, agentName: agent.name, ranAt, status: "error", eatenWords: [], config: null, audio: null, issues: [], error: "API ključ nije postavljen (env)" };
  }
  try {
    const data = await getAgentConfig(agent);
    const config = await auditAgentConfig(agent, data);
    const audio = await auditAgentAudio(agent, config);

    const issues: string[] = [];
    if (audio.eatenWords.length) issues.push(`Jede riječi: ${audio.eatenWords.join(", ")}`);
    if (!config.hasEndCall) issues.push("Nema end_call alata (poziv se ne prekida)");
    if (config.disableFirstMsgInterruptions !== true) issues.push("Može stati usred prve rečenice");
    const critConfig = config.checks.some((c) => c.level === "crit");

    let status: RivaStatus = "clean";
    if (audio.eatenWords.length > 0 || !config.hasEndCall || critConfig) status = "fail";
    else if (config.checks.some((c) => c.level === "warn")) status = "warn";

    return {
      agentKey: agent.key,
      agentName: agent.name,
      agentResolvedName: (data.name as string) ?? undefined,
      ranAt,
      status,
      eatenWords: audio.eatenWords,
      config,
      audio,
      issues,
    };
  } catch (e) {
    return { agentKey: agent.key, agentName: agent.name, ranAt, status: "error", eatenWords: [], config: null, audio: null, issues: [], error: e instanceof Error ? e.message : "unknown" };
  }
}
