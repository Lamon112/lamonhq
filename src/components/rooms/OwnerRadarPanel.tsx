"use client";

import { useEffect, useState } from "react";
import { Radar, Sparkles, Clock } from "lucide-react";

interface BatchSummary {
  id: string;
  batch_date: string;
  new_count: number;
  rotated_count: number;
  primary_city: string | null;
  status: string;
  notion_page_id: string | null;
  jarvis_pushed_at: string | null;
}

export function OwnerRadarPanel() {
  const [batches, setBatches] = useState<BatchSummary[] | null>(null);
  const [todayHasBatch, setTodayHasBatch] = useState<boolean | null>(null);

  async function refresh() {
    try {
      const r = await fetch("/api/owner-radar/batches").then((r) => r.json());
      setBatches(r.batches ?? []);
      const today = new Date().toISOString().slice(0, 10);
      setTodayHasBatch(
        (r.batches ?? []).some((b: BatchSummary) => b.batch_date === today),
      );
    } catch {
      setBatches([]);
      setTodayHasBatch(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="space-y-4">
      {/* Header card */}
      <div className="rounded-lg border border-amber-400/40 bg-gradient-to-br from-amber-500/10 via-bg-card/60 to-bg-card/40 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-amber-400/50 bg-amber-500/15">
            <Radar size={22} className="text-amber-300" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-text">Owner Radar</h3>
            <p className="mt-1 text-sm text-text-muted">
              Dnevni motor — 5 novih + 5 rotiranih vlasnika klinika sa
              100-param profilom, composite score-om (vrijednost ×
              dohvatljivost × bol / 10), preporučenim kanalom i gotovim
              IG DM-om. Cron 06:00. Leo šalje ručno; HQ pripremi.
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-amber-200">
                IG DM track
              </span>
              <span className="rounded border border-text-muted/30 bg-bg-card/40 px-2 py-0.5 text-text-muted">
                Non-IG → Sales Queue (setteri)
              </span>
              <span className="rounded border border-text-muted/30 bg-bg-card/40 px-2 py-0.5 text-text-muted">
                Notion + Jarvis sync
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Today's batch status */}
      <div className="rounded-lg border border-text-muted/30 bg-bg-card/40 p-4">
        <div className="flex items-center gap-2">
          <Clock size={16} className="text-text-muted" />
          <span className="text-sm font-semibold text-text">Današnji batch</span>
        </div>
        <div className="mt-2 text-sm">
          {todayHasBatch === null ? (
            <span className="text-text-muted">Učitavam…</span>
          ) : todayHasBatch ? (
            <span className="text-emerald-300">
              ✓ Batch isporučen — otvori kartice ispod
            </span>
          ) : (
            <span className="text-amber-200">
              ⏳ Batch još nije pripremljen. Cron pokreće u 06:00 Zagreb.
              Enrichment pipeline + cron deploy stiže sutra.
            </span>
          )}
        </div>
      </div>

      {/* Recent batches list */}
      <div className="rounded-lg border border-text-muted/30 bg-bg-card/40">
        <div className="border-b border-text-muted/20 p-3">
          <span className="text-sm font-semibold text-text">Zadnji batchevi</span>
        </div>
        <div className="divide-y divide-text-muted/15">
          {batches === null ? (
            <div className="p-4 text-sm text-text-muted">Učitavam…</div>
          ) : batches.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">
              Još nema isporučenih batcheva. Prvi batch stiže s prvim
              uspješnim cron pokretom — ili manualno preko POST{" "}
              <code className="rounded bg-bg-card/60 px-1.5 py-0.5 text-xs">
                /api/owner-radar/run-batch
              </code>
              .
            </div>
          ) : (
            batches.slice(0, 14).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between p-3 text-sm"
              >
                <div>
                  <span className="font-mono text-text">{b.batch_date}</span>
                  <span className="ml-3 text-text-muted">
                    {b.new_count} new · {b.rotated_count} rotated
                  </span>
                  {b.primary_city && (
                    <span className="ml-2 text-amber-200">
                      {b.primary_city}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`rounded px-2 py-0.5 ${
                      b.status === "delivered"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : b.status === "failed"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-200"
                    }`}
                  >
                    {b.status}
                  </span>
                  {b.jarvis_pushed_at && (
                    <Sparkles size={12} className="text-amber-300" />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Build status footnote */}
      <div className="text-xs text-text-muted">
        <span className="font-mono">v0.1</span> · schema landed
        2026-05-20 · enrichment pipeline + scrapers in flight · prvi
        production batch ~2026-05-22
      </div>
    </div>
  );
}
