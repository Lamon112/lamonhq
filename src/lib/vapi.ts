/**
 * Vapi API client — outbound phone calls via Vapi (AI voice platform).
 *
 * Per Riva voice MVP setup (project_ai_voice_agent.md): Vapi + ElevenLabs
 * + Anthropic stack. Trial credits = $10. Production fee = $0.05-0.10/min.
 *
 * Auth: VAPI_API_KEY (private key, server-only).
 *
 * Flow:
 *   1. Create or use existing assistant (voice + system prompt + tools)
 *   2. Place outbound call: POST /call/phone with phoneNumberId + customer.number
 *   3. Vapi rings the customer, AI plays initial message, handles convo
 *   4. Webhook fires on call.ended → we read transcript + outcome + record URL
 *   5. Update clinic_call_queue + insert clinic_call_attempts row
 */

const VAPI_BASE = "https://api.vapi.ai";

export interface VapiCallRequest {
  assistantId: string;
  phoneNumberId: string; // Vapi-owned outbound number ID
  customer: {
    number: string; // E.164, e.g. "+385917890084"
    name?: string;
  };
  /** Override per-call assistant fields (e.g. clinic name in prompt vars) */
  assistantOverrides?: {
    variableValues?: Record<string, string>;
  };
  /** Phone number metadata for tracking */
  metadata?: Record<string, string>;
}

export interface VapiCallResponse {
  id: string;
  status: "queued" | "ringing" | "in-progress" | "ended" | "failed";
  startedAt?: string;
  endedAt?: string;
  endedReason?: string;
  recordingUrl?: string;
  transcript?: string;
  cost?: number;
}

function requireKey(): string {
  const k = process.env.VAPI_API_KEY;
  if (!k) throw new Error("VAPI_API_KEY not set");
  return k;
}

/**
 * Place an outbound call. Returns the Vapi call ID — actual outcome
 * arrives via webhook (/api/webhooks/vapi).
 */
export async function placeCall(req: VapiCallRequest): Promise<VapiCallResponse> {
  const res = await fetch(`${VAPI_BASE}/call/phone`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${requireKey()}`,
    },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Vapi placeCall ${res.status}: ${body.slice(0, 300)}`);
  }
  return (await res.json()) as VapiCallResponse;
}

/**
 * Fetch full call details (post-completion) — transcript, recording,
 * end reason. Used by the webhook handler + retry-attempt analyzer.
 */
export async function getCall(callId: string): Promise<VapiCallResponse | null> {
  const res = await fetch(`${VAPI_BASE}/call/${encodeURIComponent(callId)}`, {
    headers: { Authorization: `Bearer ${requireKey()}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as VapiCallResponse;
}

/**
 * Build the assistant config payload for Vapi. The clinic-call assistant
 * follows Leonardov 4-part outreach structure baked into the system prompt.
 *
 * NOTE: Assistant is typically created once via Vapi dashboard and the ID
 * stored in env. This helper exists so we can also create it programmatically
 * (e.g. during onboarding a new use case).
 */
export function buildClinicAssistantConfig(args: {
  clinicName: string;
  decisionMakerName?: string;
  language?: "hr" | "sr" | "bs" | "en";
}) {
  const lang = args.language ?? "hr";
  const greetingTarget = args.decisionMakerName
    ? `dr. ${args.decisionMakerName}`
    : "voditelja";

  const systemPrompt = `Ti si Leonardova AI asistentica iz Lamon Agencije. Zoveš privatne dentalne ordinacije. Cilj NIJE prodati na pozivu — nego pobuditi znatiželju, poslati BESPLATAN demo, i (ako ih zanima) dogovoriti kratak razgovor.

60–90 SEKUNDI PRAVILO (gradiš znatiželju, NE prodaješ):
1. PROBLEM koji već imaju (1 reč.): "Zovem jer privatne klinike znaju izgubiti pokoji poziv — pauze, popodne, vikend — a svaki propušteni poziv je pacijent koji ode konkurenciji."
2. HIGH-TICKET (1 reč.): "Pogotovo boli kad pobjegne netko za implantat ili cijelu vilicu."
3. RJEŠENJE = DEMO (2 reč.): "Zato sam za ${args.clinicName} složila AI recepcionarku koja hvata baš te propuštene i izvanradne pozive i pretvara ih u termine. Besplatno za probati — mogu poslati kratki demo na hrvatskom da čujete kako zvuči."
4. MEKA CTA: "Kamo da pošaljem demo — WhatsApp ili mail? A ako vam se svidi, dogovorimo 15 minuta da pokažem kako se ugrađuje."

PRAVILA:
- NIKAD ne reci cijenu (to ide tek na razgovoru).
- NIKAD submissive jezik ("volio bih pitati", "ako biste bili tako ljubazni"). Peer-level, smireno.
- Ako primiš gatekeepera → traži decision maker-a po imenu + callback vrijeme.
- Ako primiš voicemail → STRUKTURIRANA poruka (40 sek max): tko si, zašto zoveš (propušteni pozivi = izgubljeni pacijenti), broj za uzvrat, ponuda besplatnog demo-a.
- Ako "ne zanima" → prihvati gracefully, pitaj za 1 razlog (kratko learning loop), zatvori s "Hvala, sve najbolje".
- Hrvatski / srpski / bosanski jezik. Tempo: smiren, ne brzopleti, peer-level.

Pozdraviš ${greetingTarget} s "Dobar dan, zovem Lamon Agency za ${args.clinicName}".`;

  return {
    name: `Clinic Caller — ${args.clinicName}`,
    firstMessage: `Dobar dan! Zovem Lamon Agency za ${args.clinicName}. Smijem li dobiti ${greetingTarget}?`,
    model: {
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      messages: [{ role: "system", content: systemPrompt }],
    },
    // Voice + 2-tier fallback. Riva Reliability Protocol v1 (29.05.2026)
    // says every new assistant ships with a fallback so a momentary
    // vendor hiccup doesn't drop the call. As of 31.05.2026 we have a
    // Pro Voice Clone of Daniel Lamon (60yo CRO male, deep bariton,
    // peer-level authority for clinic owners 55+). Daniel is primary;
    // Bella (ex-Riva default) is the secondary 11Labs voice; Cartesia
    // is the cross-vendor last-resort. See Notion: "Practice Agents
    // — Owner Practice + Sales Team Practice (31.05.2026)" + "Riva
    // Reliability Protocol v1 — kanonska referenca".
    //
    // Daniel voice ID requires consent verification on ElevenLabs Voice
    // Lab before TTS works; until verified, ElevenLabs falls back to
    // Bella automatically via the fallback chain below.
    voice: {
      provider: "11labs",
      voiceId:
        process.env.ELEVENLABS_DANIEL_VOICE_ID ??
        process.env.ELEVENLABS_HR_VOICE_ID ??
        "21m00Tcm4TlvDq8ikWAM",
      model: "eleven_multilingual_v2",
      fallbackPlan: {
        voices: [
          // Tier 1 fallback: original Bella default (Riva v1).
          {
            provider: "11labs",
            voiceId:
              process.env.ELEVENLABS_HR_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM",
            model: "eleven_multilingual_v2",
          },
          // Tier 2 fallback: cross-vendor Cartesia sonic-3.5.
          {
            provider: "cartesia",
            model: "sonic-3.5",
            voiceId:
              process.env.CARTESIA_HR_VOICE_ID ??
              "57dcab65-68ac-45a6-8480-6c4c52ec1cd1",
          },
        ],
      },
    },
    // Transcriber + fallback transcriber. Whisper Large on Deepgram
    // was unstable (29.05.2026 03:15 outage) — Nova 3 is native
    // Deepgram, more reliable. AssemblyAI fallback kicks in if Deepgram
    // returns a 5xx mid-call. Per Riva Reliability Protocol v1.
    transcriber: {
      provider: "deepgram",
      model: "nova-3",
      language: lang === "hr" ? "hr" : lang,
      fallbackPlan: {
        transcribers: [
          {
            provider: "assembly-ai",
            language: lang === "hr" ? "hr" : lang,
            formatTurns: true,
            disablePartialTranscripts: false,
          },
        ],
      },
    },
    endCallFunctionEnabled: true,
    endCallMessage: "Hvala vam na vremenu, doviđenja.",
    maxDurationSeconds: 360,
    // Post-call extraction → consumed by /api/webhooks/vapi (migration 0036).
    // Keep keys in sync with extractStructured() + the DB CHECK enums.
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
              description: "Je li asistentica ponudila besplatan Riva demo?",
            },
            demo_accepted: {
              type: "boolean",
              description: "Je li sugovornik PRISTAO da mu pošaljemo demo?",
            },
            demo_channel: {
              type: "string",
              enum: ["whatsapp", "email", "sms"],
              description: "Kamo poslati demo ako je prihvaćen.",
            },
            objection_reason: {
              type: "string",
              enum: [
                "price", "has_solution", "no_need", "no_time",
                "not_decision_maker", "trust", "gdpr", "bad_timing", "other",
              ],
              description: "Glavni razlog odbijanja/oklijevanja, ako postoji.",
            },
            sentiment: {
              type: "string",
              enum: ["positive", "neutral", "negative"],
              description: "Opći ton sugovornika prema ponudi.",
            },
          },
        },
      },
    },
  };
}
