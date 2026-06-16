/**
 * Morning Brief — agentic "department meeting" that produces the day's top-5
 * highest-leverage priorities for Lamon (Riva/Plima B2B).
 *
 * Flow (mirrors Leonardo's Agentic OS vision):
 *   1. Gather a real data pack from Supabase (leads, clients, deals, content,
 *      Riva QA health, recent activity = what was done lately).
 *   2. Five department agents each analyze through their lens:
 *        🎯 Sales · 🎬 CMO · 📊 Data · 🔍 Research · 🛠 Dev
 *   3. CEO/Orchestrator synthesizes all findings into the 5 highest-revenue-
 *      impact actions for today, ranked.
 *
 * Returns a MorningBrief; persisted by the action/cron and rendered in the
 * Command Center room. All LLM calls use the existing ANTHROPIC_API_KEY.
 */

import Anthropic from "@anthropic-ai/sdk";
import { createClient as createAdminClient } from "@supabase/supabase-js";

const MODEL = "claude-sonnet-4-5-20250929";

function anthropic() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
}
function getServiceSupabase() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

// ─── Types ─────────────────────────────────────────────────────────────────
export interface DeptFinding {
  key: string;
  role: string;
  emoji: string;
  summary: string;
  items: string[];
  error?: string;
}
export interface Priority {
  rank: number;
  title: string;
  why: string;
  domain: string; // 🎯/🎬/📊/🔍/🛠
  action: string;
}
export interface MorningBrief {
  generatedAt: string;
  focus: string;
  priorities: Priority[];
  departments: DeptFinding[];
  model: string;
}

type SB = ReturnType<typeof getServiceSupabase>;

// ─── Data pack ─────────────────────────────────────────────────────────────
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}
function trim(rows: Record<string, unknown>[] | null, keys: string[], max = 40): string {
  if (!rows || rows.length === 0) return "nema podataka";
  return rows.slice(0, max).map((r) => keys.map((k) => `${k}=${r[k] ?? ""}`).join(" | ")).join("\n");
}

async function gatherDataPack(sb: SB) {
  const leads = await safe(async () => {
    const { data } = await sb.from("leads").select("id,name,icp_score,stage,niche,notes,onboarding_status").order("icp_score", { ascending: false }).limit(60);
    return data ?? [];
  }, [] as Record<string, unknown>[]);

  const clients = await safe(async () => {
    const { data } = await sb.from("clients").select("*").limit(30);
    return data ?? [];
  }, [] as Record<string, unknown>[]);

  const tasks = await safe(async () => {
    const { data } = await sb.from("tasks").select("*").order("created_at", { ascending: false }).limit(50);
    return data ?? [];
  }, [] as Record<string, unknown>[]);

  const content = await safe(async () => {
    const { data } = await sb.from("content_posts").select("*").order("created_at", { ascending: false }).limit(20);
    return data ?? [];
  }, [] as Record<string, unknown>[]);

  const qa = await safe(async () => {
    const { data } = await sb.from("riva_qa_runs").select("agent_name,status,eaten_words,issues,created_at").order("created_at", { ascending: false }).limit(40);
    // latest per agent
    const seen = new Set<string>();
    const latest = (data ?? []).filter((r) => {
      const k = r.agent_name as string;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return latest;
  }, [] as Record<string, unknown>[]);

  const activity = await safe(async () => {
    const { data } = await sb.from("agent_actions").select("room,action_type,title,summary,status,completed_at,created_at").order("created_at", { ascending: false }).limit(30);
    return data ?? [];
  }, [] as Record<string, unknown>[]);

  // stage counts for leads
  const stageCounts: Record<string, number> = {};
  for (const l of leads) {
    const s = (l.stage as string) ?? "?";
    stageCounts[s] = (stageCounts[s] ?? 0) + 1;
  }

  return {
    leadsSummary:
      `Lead-ovi po fazi: ${Object.entries(stageCounts).map(([s, n]) => `${s}:${n}`).join(", ") || "nema"}\n` +
      `TOP po ICP score:\n${trim(leads, ["name", "icp_score", "stage", "niche"], 20)}`,
    clientsSummary: trim(clients, ["name", "status", "monthly_fee_eur", "stage"], 30),
    tasksSummary: trim(tasks, ["title", "status", "due_date", "priority"], 40),
    contentSummary: trim(content, ["title", "status", "platform", "channel"], 20),
    qaSummary: trim(qa, ["agent_name", "status", "issues"], 10),
    activitySummary: trim(activity, ["room", "title", "status", "completed_at"], 30),
  };
}

type Pack = Awaited<ReturnType<typeof gatherDataPack>>;

// ─── LLM helpers ───────────────────────────────────────────────────────────
function extractJson<T>(text: string): T | null {
  const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "");
  const start = cleaned.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < cleaned.length; i++) {
    if (cleaned[i] === "{") depth++;
    if (cleaned[i] === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1)) as T;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function askJSON<T>(system: string, user: string, maxTokens = 800): Promise<T | null> {
  const res = await anthropic().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    temperature: 0.4,
    system,
    messages: [{ role: "user", content: user }],
  });
  const text = res.content.map((c) => (c.type === "text" ? c.text : "")).join("");
  return extractJson<T>(text);
}

const RULES =
  "Govoriš hrvatski. Bez em-dasha. EUR, nikad kuna. Bez izmišljanja brojki (koristi samo podatke iz packa). Konkretno i revenue-orijentirano. Lamon prodaje Rivu (AI recepcija) premium klinikama; cilj su prva 3 plaćena klijenta (B.DENT, Mostarac, Dentorium) i agencijski partnerski kanal.";

const DEPARTMENTS: Array<{ key: string; role: string; emoji: string; lens: string; pick: (p: Pack) => string }> = [
  {
    key: "sales", role: "Sales Rep", emoji: "🎯",
    lens: "Pronađi vruće lead-ove, pozive za pripremiti, follow-upove koji klize i dealove blizu zatvaranja. Što danas najviše pomiče prema zatvaranju klijenta?",
    pick: (p) => `LEADOVI:\n${p.leadsSummary}\n\nKLIJENTI:\n${p.clientsSummary}\n\nNEDAVNA AKTIVNOST:\n${p.activitySummary}`,
  },
  {
    key: "cmo", role: "CMO", emoji: "🎬",
    lens: "Odredi JEDan najbolji komad sadržaja za snimiti/objaviti danas (po dosegu i konverziji prema klinikama/vlasnicima). Predloži hook.",
    pick: (p) => `SADRŽAJ:\n${p.contentSummary}\n\nLEADOVI/NIŠE:\n${p.leadsSummary}`,
  },
  {
    key: "data", role: "Data Analyst", emoji: "📊",
    lens: "Rangiraj sve po revenue impactu. Što danas donosi najviše novca i gdje curi? Budi hladan i brojčan (samo iz podataka).",
    pick: (p) => `LEADOVI:\n${p.leadsSummary}\n\nKLIJENTI:\n${p.clientsSummary}\n\nZADACI:\n${p.tasksSummary}`,
  },
  {
    key: "research", role: "Researcher", emoji: "🔍",
    lens: "Dodaj tržišni i prospekt kontekst. Koga danas istražiti/produbiti (klinika ili agencija partner) i zašto je sad pravi trenutak?",
    pick: (p) => `LEADOVI:\n${p.leadsSummary}\n\nNEDAVNA AKTIVNOST:\n${p.activitySummary}`,
  },
  {
    key: "dev", role: "Developer", emoji: "🛠",
    lens: "Označi što je puklo ili je rizik u alatima/sustavima (posebno Riva QA). Ako je sve čisto, reci to kratko.",
    pick: (p) => `RIVA QA (zadnje po agentu):\n${p.qaSummary}\n\nNEDAVNA AKTIVNOST:\n${p.activitySummary}`,
  },
];

async function runDept(d: (typeof DEPARTMENTS)[number], pack: Pack): Promise<DeptFinding> {
  const system = `Ti si ${d.role} u Lamon agentskom timu. ${d.lens}\n${RULES}\nVrati ISKLJUČIVO JSON: {"summary":"1-2 rečenice","items":["3-5 kratkih konkretnih nalaza"]}`;
  const parsed = await safe(
    () => askJSON<{ summary: string; items: string[] }>(system, `Podaci:\n${d.pick(pack)}`, 700),
    null,
  );
  if (!parsed) return { key: d.key, role: d.role, emoji: d.emoji, summary: "Nije uspjelo generiranje.", items: [], error: "llm" };
  return { key: d.key, role: d.role, emoji: d.emoji, summary: parsed.summary, items: parsed.items ?? [] };
}

async function runCEO(depts: DeptFinding[]): Promise<{ focus: string; priorities: Priority[] }> {
  const deptText = depts.map((d) => `${d.emoji} ${d.role}: ${d.summary}\n- ${d.items.join("\n- ")}`).join("\n\n");
  const system =
    `Ti si CEO/Orchestrator Lamona. Tvojih 5 odjela ti je dalo nalaze. Spoji ih i odredi 5 NAJVAŽNIJIH stvari za danas, rangirano po revenue impactu (1 = najvažnije). Svaka mora biti konkretna akcija koju Leonardo može odraditi danas.\n${RULES}\n` +
    `Vrati ISKLJUČIVO JSON: {"focus":"jedna rečenica fokusa dana","priorities":[{"rank":1,"title":"kratko","why":"zašto (impact)","domain":"emoji odjela","action":"konkretan prvi korak"}]} (točno 5 prioriteta)`;
  const parsed = await safe(() => askJSON<{ focus: string; priorities: Priority[] }>(system, `Nalazi odjela:\n${deptText}`, 1400), null);
  if (!parsed) return { focus: "Fokus: zatvori prva 3 klijenta.", priorities: [] };
  return { focus: parsed.focus ?? "", priorities: (parsed.priorities ?? []).slice(0, 5) };
}

// ─── Public ────────────────────────────────────────────────────────────────
export async function runMorningBrief(): Promise<MorningBrief> {
  const sb = getServiceSupabase();
  const pack = await gatherDataPack(sb);
  // Departments run in parallel so the whole meeting fits a serverless timeout.
  const departments: DeptFinding[] = await Promise.all(DEPARTMENTS.map((d) => runDept(d, pack)));
  const { focus, priorities } = await runCEO(departments);
  return { generatedAt: new Date().toISOString(), focus, priorities, departments, model: MODEL };
}
