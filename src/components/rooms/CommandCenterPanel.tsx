"use client";

/**
 * Command Center — Leonardo's agentic morning brief.
 * 5 department agents + CEO orchestrator "meet" and produce the day's top-5
 * highest-leverage priorities. Loads the latest brief; "Pokreni jutarnji
 * sastanak" runs a fresh meeting on demand.
 */

import { useEffect, useState, useTransition } from "react";
import { Sparkles, RefreshCw, Crown } from "lucide-react";
import { getLatestBrief, runMorningBriefNow } from "@/app/actions/morningBrief";
import type { Priority, DeptFinding } from "@/lib/morningBrief";

interface BriefView {
  generatedAt: string | null;
  focus: string | null;
  priorities: Priority[];
  departments: DeptFinding[];
}

function fmt(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("hr-HR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

export function CommandCenterPanel() {
  const [brief, setBrief] = useState<BriefView | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    const row = await getLatestBrief();
    setBrief(row ? { generatedAt: row.generated_at, focus: row.focus, priorities: row.priorities ?? [], departments: row.departments ?? [] } : null);
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, []);

  function handleRun() {
    setMsg(null);
    startTransition(async () => {
      const res = await runMorningBriefNow();
      if (!res.ok || !res.brief) {
        setMsg(`Greška: ${res.error ?? "nepoznato"}`);
        return;
      }
      setBrief({ generatedAt: res.brief.generatedAt, focus: res.brief.focus, priorities: res.brief.priorities, departments: res.brief.departments });
      setLoading(false);
      setMsg(res.persisted ? "Sastanak gotov ✅" : "Sastanak gotov (nije spremljeno u bazu - migracija/ključ još nije postavljen)");
    });
  }

  return (
    <div className="mt-4">
      {/* header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-text-dim">
          {loading ? "Učitavam…" : brief?.generatedAt ? `Zadnji sastanak: ${fmt(brief.generatedAt)}` : "Još nema jutarnjeg brief-a"}
        </div>
        <button
          onClick={handleRun}
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-sm font-medium text-gold transition-colors hover:border-gold/70 disabled:opacity-50"
        >
          <RefreshCw size={14} className={pending ? "animate-spin" : ""} />
          {pending ? "Sastanak u tijeku…" : "Pokreni jutarnji sastanak"}
        </button>
      </div>

      {msg && <div className="mb-3 rounded-lg border border-border bg-bg-card/60 px-3 py-2 text-sm text-text-dim">{msg}</div>}

      {!loading && !brief && (
        <div className="rounded-lg border border-dashed border-border bg-bg-card/60 p-6 text-center text-sm text-text-dim">
          Klikni „Pokreni jutarnji sastanak“ da tvoj tim agenata odluči 5 najvažnijih stvari za danas. (~30-60 s)
        </div>
      )}

      {brief && (
        <>
          {/* focus of the day */}
          {brief.focus && (
            <div className="mb-4 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3">
              <div className="text-[10px] uppercase tracking-[0.2em] text-gold">Fokus dana</div>
              <div className="mt-1 text-base font-semibold text-text">{brief.focus}</div>
            </div>
          )}

          {/* top 5 priorities */}
          <div className="mb-5">
            <div className="mb-2 text-sm font-semibold text-text">5 najvažnijih stvari danas</div>
            <div className="space-y-2">
              {brief.priorities.map((p) => (
                <div key={p.rank} className="flex gap-3 rounded-xl border border-border bg-bg-card/60 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 font-bold text-gold">{p.rank}</div>
                  <div className="min-w-0">
                    <div className="font-semibold text-text">
                      <span className="mr-1">{p.domain}</span>
                      {p.title}
                    </div>
                    <div className="text-sm text-text-dim">{p.why}</div>
                    <div className="mt-1 text-sm text-emerald-400">→ {p.action}</div>
                  </div>
                </div>
              ))}
              {brief.priorities.length === 0 && <div className="text-sm text-text-muted">Nema prioriteta (pokreni sastanak ponovno).</div>}
            </div>
          </div>

          {/* agent board */}
          <div className="mb-2 text-sm font-semibold text-text">Tim agenata</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-gold/30 bg-gold/5 p-3 sm:col-span-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-gold">
                <Crown size={15} /> CEO / Orchestrator
              </div>
              <div className="mt-1 text-sm text-text-dim">Spojio nalaze svih odjela i rangirao 5 prioriteta po revenue impactu.</div>
            </div>
            {brief.departments.map((d) => (
              <div key={d.key} className="rounded-xl border border-border bg-bg-card/60 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-text">
                  <span>{d.emoji}</span> {d.role}
                </div>
                <div className="mt-1 text-[13px] text-text-dim">{d.summary}</div>
                {d.items.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[13px] text-text-dim">
                    {d.items.map((it, i) => (
                      <li key={i}>• {it}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-4 flex items-center gap-2 text-[11px] text-text-muted">
        <Sparkles size={12} /> Agenti čitaju tvoje prave podatke (leadovi, klijenti, dealovi, sadržaj, Riva QA, nedavna aktivnost). Bez izmišljenih brojki.
      </div>
    </div>
  );
}
