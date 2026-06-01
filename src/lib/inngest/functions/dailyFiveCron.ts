/**
 * Jarvis Daily 5 — svaki dan u 08:00 Zagreb Leonardo dobiva 5 prioriteta
 * analiziranih protiv Limitless Plan v2.0 (north star).
 *
 * Format svake stavke:
 *   1) Konkretna akcija (što napraviti, kad, koliko traje)
 *   2) Zašto (dugovječnost · biznis · brand)
 *   3) Faza-leverage (utjecaj trenutne faze + sljedećih faza)
 *
 * Cron: 06:00 UTC = 08:00 Zagreb summer / 07:00 Zagreb winter.
 * Inngest cron string "TZ=Europe/Zagreb 0 8 * * *" automatski handla DST.
 *
 * V1 (sada): Limitless Plan kontext je inline hardcoded — jedan jedini izvor
 * istine. Kad prijeđemo s Faze N na N+1, ovaj fajl se ažurira (komentar
 * + CURRENT_PHASE konstanta).
 *
 * V2 (kasnije, kad bude potrebno): kontekst iz Supabase tabele
 * `limitless_plan_state` koja drži current_phase + completed_yesterday +
 * outstanding_priorities. Daily 5 onda zna što je palo i prioritizira po
 * tome.
 *
 * Vidi Notion: "📖 LAMON LEGACY SYSTEM · Master Documentation".
 */

import Anthropic from "@anthropic-ai/sdk";
import { inngest } from "../client";
import { pushTelegramNotification } from "@/app/actions/telegram";

// ───────────────────────────────────────────────────────────────────────
// LIMITLESS PLAN v2.0 KONTEKST (north star)
// Ažurirati kad prelazimo iz jedne faze u drugu.
// ───────────────────────────────────────────────────────────────────────

const CURRENT_PHASE = "Faza 0 · Verify + pilot (1.6.-7.6.2026)";

const LIMITLESS_CONTEXT = `# Limitless Plan v2.0 (north star)

## Ultimativni cilj (2030+)
Za 4 godine vlasnici velikih HR kuća (hotela, klinika, marina, vinarija)
zovu Leonarda Lamona prvog za strateški savjet o cijelom životu, ne samo o
AI-ju. Net worth €15M+. Passive €40K+/mj. Sloboda biranja čime se bavi
dnevno. Top 50 HR vlasnika u izravnoj kontakt listi.

## Tri stuba Lamon ekosustava
1. **Plima paket** (cash flow): AI Riva + Daniel + AI ads · €800-4.000/mj
2. **Legacy Plan** (trust + premium): 3-tier advisory €5K-50K + retainer
3. **SideHustle B2C** (brand + base): trenutno €2.6K MRR

## 8 faza
- Faza 0 (1.-7.6.2026): Verify + pilot — 1 Plima pilot (Apex) + 1 Legacy pitch (Bevanda)
- Faza 1 (lipanj-srpanj): 5 Plima + 1-2 Legacy = €5K MRR + €18-36K cash
- Faza 2 (kolovoz-listopad): 30 Plima + 6 Legacy = €50K MRR ekvivalent
- Faza 3 (studeni 2026 - veljača 2027): 50+ Plima + 12 Legacy cross-vertical
- Faza 4 (ožujak-kolovoz 2027): 100+ Plima + 25 Legacy = €200K MRR ekvivalent
- Faza 5 (rujan 2027 - prosinac 2028): €4M+ likvidno + 3-4 stana + 5 equity
- Faza 6 (2029): Top 50 vlasnika kontakt + 5 board pozicija + €8M net
- Faza 7 (2030+): Limitless — €15M+ net + €40K passive + sloboda

## Life Domains (NE smije biti zanemarena nijedna)
1. Financije · 2. Zdravlje tijela · 3. Zdravlje uma · 4. Obitelj
5. Romantika · 6. Prijatelji · 7. Smisao

Najveći rizik plana: optimizacija Domene 1 (financije) na štetu 2-7.
€15M net worth bez zdravlja, prijatelja, obitelji = poraz, ne pobjeda.
Sleep ≥7h, trening 4× tj, obitelj svaki tjedan = NON-NEGOTIABLE.

## Trust Ledger pravila
- Pravilo "deset prije jednog" — 10 puta dat prije nego što tražiš
- Cilj 5:1 dat/traženo omjer
- Legacy Plan klijenti ulaze automatski u Tier 2 (Trust circle)`;

// ───────────────────────────────────────────────────────────────────────
// DAILY 5 GENERATOR
// ───────────────────────────────────────────────────────────────────────

interface Priority {
  position: number;
  action: string;
  why: string;
  leverage: string;
  time_estimate?: string;
}

interface DailyFive {
  date: string;
  current_phase: string;
  priorities: Priority[];
  meta_note?: string; // npr. "danas Bevanda večera, fokus na pripremu"
}

const SYSTEM_PROMPT = `Ti si Jarvis, Leonardov osobni AI strateg. Svaki dan u 08:00 Zagreb šalješ mu 5 prioriteta na Telegram.

KRITIČNI KRITERIJI za svaki prioritet:
1. **Maksimalan utjecaj na ultimativni cilj** (Limitless Plan, vidi kontekst)
2. **Specifičan za trenutnu fazu** (gdje smo + što treba sutra premiestiti)
3. **Pokriva više domena** kad moguće (financije + zdravlje + odnosi balansirani kroz tjedan)

PRAVILA FORMATA:
- Točno 5 prioriteta, ne 4, ne 6
- Svaki prioritet IMA: kratku akciju (1 rečenica), zašto (1-2 rečenice), faza-leverage (1 rečenica)
- HRVATSKI JEZIK, čist, bez engleskih žargona (CRM, lead, sales, demo OK ako su brand-related)
- BEZ em-dasha (—). Koristi točke, zareze, dvotočke.
- Konkretni timing kad moguće (npr. "10:30 (30 min)" ili "popodne 1h")

BALANS:
- 2-3 prioriteta = posao (Plima sales, Legacy delivery, Daniel ops)
- 1 prioritet = strateški/relationship (Petra, top prospects, brand)
- 1 prioritet = osobno/dugovječnost (sport, sleep, obitelj, čitanje)

OUTPUT: ČISTI JSON, bez markdown wrapping, bez objašnjenja.

Schema:
{
  "date": "YYYY-MM-DD",
  "current_phase": "string",
  "meta_note": "opcijska 1 rečenica o danu",
  "priorities": [
    {
      "position": 1,
      "action": "Konkretna akcija (jedna rečenica)",
      "why": "Zašto (1-2 rečenice o utjecaju)",
      "leverage": "Faza-leverage (jedna rečenica)",
      "time_estimate": "Opcijska procjena vremena"
    },
    ...4 more...
  ]
}`;

async function generateDailyFive(): Promise<DailyFive> {
  const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  const today = new Date();
  const dayName = today.toLocaleDateString("hr-HR", { weekday: "long" });
  const dateStr = today.toISOString().split("T")[0];

  const userMsg = `Generiraj Leonardov Daily 5 za **${dayName} ${dateStr}**.

# KONTEKST

${LIMITLESS_CONTEXT}

# TRENUTNA FAZA

${CURRENT_PHASE}

# DAN U TJEDNU
${dayName} — uzmi u obzir tipičan ritam (npr. ponedjeljak = teški dan, vikend = lakši + relationships).

# UPUTE

Vrati JSON s 5 prioriteta po pravilima iz system prompta. Bez markdown, bez objašnjenja prije ili poslije JSON-a.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 2048,
    system: [{ type: "text", text: SYSTEM_PROMPT }],
    messages: [{ role: "user", content: userMsg }],
  });

  const block = message.content.find((b) => b.type === "text");
  const raw = block && block.type === "text" ? block.text.trim() : "{}";
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  return JSON.parse(cleaned) as DailyFive;
}

// ───────────────────────────────────────────────────────────────────────
// TELEGRAM FORMATTER
// ───────────────────────────────────────────────────────────────────────

function formatForTelegram(five: DailyFive): string {
  const date = new Date(five.date).toLocaleDateString("hr-HR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const lines: string[] = [];
  lines.push(`🎯 *DAILY 5 · ${date}*`);
  lines.push(`_${five.current_phase}_`);
  lines.push("");

  if (five.meta_note) {
    lines.push(`📌 ${five.meta_note}`);
    lines.push("");
  }

  for (const p of five.priorities) {
    lines.push(
      `*${p.position}* · ${escapeMarkdown(p.action)}${p.time_estimate ? ` _(${escapeMarkdown(p.time_estimate)})_` : ""}`,
    );
    lines.push(`   _Zašto:_ ${escapeMarkdown(p.why)}`);
    lines.push(`   _Leverage:_ ${escapeMarkdown(p.leverage)}`);
    lines.push("");
  }

  lines.push("_Otvori dan pažljivo. Akcija._");
  lines.push("— Jarvis");

  return lines.join("\n");
}

function escapeMarkdown(s: string): string {
  // Minimal Telegram markdown escape — stars + underscores + brackets
  return s.replace(/([_*\[\]`])/g, "\\$1");
}

// ───────────────────────────────────────────────────────────────────────
// INNGEST CRON
// ───────────────────────────────────────────────────────────────────────

export const dailyFiveCron = inngest.createFunction(
  {
    id: "daily-five-cron",
    name: "Jarvis — Daily 5 (08:00 Zagreb)",
    retries: 1,
    triggers: [{ cron: "TZ=Europe/Zagreb 0 8 * * *" }],
  },
  async ({ step }) => {
    // 1. Generate via Claude
    const five = await step.run("generate-daily-five", generateDailyFive);

    // 2. Format for Telegram
    const text = await step.run("format-for-telegram", () =>
      formatForTelegram(five),
    );

    // 3. Send via Telegram (briefing kind — Leonardo opt-in)
    await step.run("push-telegram", async () => {
      await pushTelegramNotification("briefing", text, undefined, {
        parseMode: "Markdown",
      });
    });

    return {
      ran: true,
      date: five.date,
      current_phase: five.current_phase,
      priority_count: five.priorities.length,
      meta_note: five.meta_note,
    };
  },
);

/**
 * Manual trigger helper za testing.
 * Pozivaš preko: await inngest.send({ name: "manual/daily-five-test" });
 * ili preko CLI script-a.
 */
export const dailyFiveManualTest = inngest.createFunction(
  {
    id: "daily-five-manual-test",
    name: "Jarvis — Daily 5 manual test trigger",
    triggers: [{ event: "manual/daily-five-test" }],
  },
  async ({ step }) => {
    const five = await step.run("generate", generateDailyFive);
    const text = await step.run("format", () => formatForTelegram(five));
    await step.run("push", async () => {
      await pushTelegramNotification("briefing", text, undefined, {
        parseMode: "Markdown",
      });
    });
    return { sent: true, preview: text.slice(0, 200) };
  },
);
