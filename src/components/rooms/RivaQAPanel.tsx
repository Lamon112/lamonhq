"use client";

/**
 * Riva QA panel — live health of every Riva voice agent.
 * Reads the latest riva_qa_runs row per agent; "Pokreni audit" runs a fresh
 * config + audio word-eating audit across all agents and refreshes.
 */

import { useEffect, useState, useTransition } from "react";
import { Activity, RefreshCw, CheckCircle2, AlertTriangle, XCircle, HelpCircle } from "lucide-react";
import { getLatestRivaQaRuns, runRivaQaAudit, type RivaQaRunRow } from "@/app/actions/rivaQa";

const STATUS_META: Record<string, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  clean: { label: "Čisto", cls: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10", Icon: CheckCircle2 },
  warn: { label: "Upozorenje", cls: "text-amber-400 border-amber-500/40 bg-amber-500/10", Icon: AlertTriangle },
  fail: { label: "Pao", cls: "text-red-400 border-red-500/40 bg-red-500/10", Icon: XCircle },
  error: { label: "Greška", cls: "text-text-muted border-border bg-bg-card", Icon: HelpCircle },
};

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("hr-HR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function Flag({ ok, label }: { ok: boolean | null; label: string }) {
  const good = ok === true;
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${good ? "text-emerald-400" : "text-red-400"}`}>
      {good ? "✓" : "✗"} {label}
    </span>
  );
}

export function RivaQAPanel() {
  const [runs, setRuns] = useState<RivaQaRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    const rows = await getLatestRivaQaRuns();
    setRuns(rows);
    setLoading(false);
  }

  useEffect(() => {
    // Mount fetch: setState happens post-await (async), legitimate data load.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, []);

  function handleRun() {
    setMsg(null);
    startTransition(async () => {
      const res = await runRivaQaAudit();
      if (!res.ok) {
        setMsg(`Greška: ${res.error ?? "nepoznato"}`);
        return;
      }
      setRuns(res.rows);
      setLoading(false);
      const broken = res.rows.filter((r) => r.status === "fail" || r.status === "error").length;
      const saved = res.persisted ? "" : " (nije spremljeno u bazu — migracija/ključ još nije postavljen)";
      setMsg((broken === 0 ? "Audit gotov — svi agenti čisti ✅" : `Audit gotov — ${broken} agent(a) ima problem`) + saved);
    });
  }

  const summary = runs.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="mt-4">
      {/* Header / summary */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-sm">
          <Activity size={16} className="text-gold" />
          <span className="text-text-dim">
            {loading
              ? "Učitavam…"
              : `${summary.clean ?? 0} čistih · ${summary.warn ?? 0} upozorenja · ${summary.fail ?? 0} palih · ${summary.error ?? 0} grešaka`}
          </span>
        </div>
        <button
          onClick={handleRun}
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-sm font-medium text-gold transition-colors hover:border-gold/70 disabled:opacity-50"
        >
          <RefreshCw size={14} className={pending ? "animate-spin" : ""} />
          {pending ? "Auditiram…" : "Pokreni audit"}
        </button>
      </div>

      {msg && <div className="mb-3 rounded-lg border border-border bg-bg-card/60 px-3 py-2 text-sm text-text-dim">{msg}</div>}

      {!loading && runs.length === 0 && (
        <div className="rounded-lg border border-dashed border-border bg-bg-card/60 p-6 text-center text-sm text-text-dim">
          Još nema audita. Klikni „Pokreni audit“ da provjeriš sve Riva agente.
        </div>
      )}

      {/* Agent cards */}
      <div className="space-y-3">
        {runs.map((r) => {
          const meta = STATUS_META[r.status] ?? STATUS_META.error;
          const { Icon } = meta;
          return (
            <div key={r.id} className="rounded-xl border border-border bg-bg-card/60 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold text-text">{r.agent_name}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}>
                      <Icon size={12} /> {meta.label}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-text-muted">
                    {r.model ?? "?"} · zadnji audit {fmtTime(r.created_at)} · {r.triggered_by === "cron" ? "auto" : "ručno"}
                  </div>
                </div>
              </div>

              {/* config flags */}
              <div className="mt-2 flex flex-wrap gap-2">
                <Flag ok={r.has_end_call} label="end_call" />
                <Flag ok={r.disable_first_msg_interruptions} label="ne staje u pozdravu" />
                <Flag ok={r.phoneme_count === 0} label={`rječnik (${r.phoneme_count ?? "?"} phoneme)`} />
              </div>

              {/* eaten words */}
              {r.eaten_words.length > 0 && (
                <div className="mt-2 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-300">
                  Jede riječi: <span className="font-medium">{r.eaten_words.join(", ")}</span>
                </div>
              )}

              {/* issues */}
              {r.issues.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-text-dim">
                  {r.issues.map((i, idx) => (
                    <li key={idx}>• {i}</li>
                  ))}
                </ul>
              )}

              {r.error_text && <div className="mt-2 text-sm text-text-muted">Greška: {r.error_text}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
