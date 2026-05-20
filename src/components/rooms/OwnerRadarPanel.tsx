"use client";

import { useEffect, useState } from "react";
import {
  Radar,
  Sparkles,
  Clock,
  Copy,
  Check,
  AlertTriangle,
  MapPin,
  MessageCircle,
  AtSign,
  Mail,
  Phone,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { OwnerRadarClinic } from "@/lib/agentOwnerRadar";
import { packageLabel } from "@/lib/agentOwnerRadar";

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

interface TodayPayload {
  ok: boolean;
  batch: {
    id: string;
    batch_date: string;
    new_count: number;
    rotated_count: number;
    primary_city: string | null;
    status: string;
  } | null;
  clinics: OwnerRadarClinic[];
}

export function OwnerRadarPanel() {
  const [batches, setBatches] = useState<BatchSummary[] | null>(null);
  const [today, setToday] = useState<TodayPayload | null>(null);

  async function refresh() {
    try {
      const [listRes, todayRes] = await Promise.all([
        fetch("/api/owner-radar/batches").then((r) => r.json()),
        fetch("/api/owner-radar/today").then((r) => r.json()),
      ]);
      setBatches(listRes.batches ?? []);
      setToday(todayRes ?? null);
    } catch {
      setBatches([]);
      setToday({ ok: false, batch: null, clinics: [] });
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  const todayHasBatch = !!today?.batch;

  return (
    <div className="space-y-4">
      {/* ── Header card ──────────────────────────────────────── */}
      <div className="rounded-lg border border-amber-400/40 bg-gradient-to-br from-amber-500/10 via-bg-card/60 to-bg-card/40 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-amber-400/50 bg-amber-500/15">
            <Radar size={22} className="text-amber-300" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-text">Owner Radar</h3>
            <p className="mt-1 text-sm text-text-muted">
              Dnevni motor — 5 novih + 5 rotiranih vlasnika klinika sa
              100-param profilom, composite score-om i gotovim IG DM-om.
              Leo šalje ručno; HQ pripremi.
            </p>
          </div>
        </div>
      </div>

      {/* ── Today's batch summary ────────────────────────────── */}
      <div className="rounded-lg border border-text-muted/30 bg-bg-card/40 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Clock size={16} className="text-text-muted" />
          <span className="text-sm font-semibold text-text">
            Današnji batch
          </span>
          {today?.batch && (
            <>
              <span className="text-text-muted">·</span>
              <span className="text-sm text-emerald-300">
                ✓ {today.batch.new_count} novih + {today.batch.rotated_count}{" "}
                rotated
              </span>
              {today.batch.primary_city && (
                <span className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200">
                  {today.batch.primary_city}
                </span>
              )}
            </>
          )}
        </div>
        {today === null ? (
          <div className="mt-2 text-sm text-text-muted">Učitavam…</div>
        ) : !todayHasBatch ? (
          <div className="mt-2 text-sm text-amber-200">
            ⏳ Batch još nije pripremljen. Cron pokreće u 06:00 Zagreb.
          </div>
        ) : null}
      </div>

      {/* ── Clinic cards ──────────────────────────────────────── */}
      {today?.clinics && today.clinics.length > 0 && (
        <div className="space-y-3">
          {today.clinics.map((c, i) => (
            <ClinicCard key={c.id} clinic={c} rank={i + 1} />
          ))}
        </div>
      )}

      {/* ── Recent batches list ──────────────────────────────── */}
      <div className="rounded-lg border border-text-muted/30 bg-bg-card/40">
        <div className="border-b border-text-muted/20 p-3">
          <span className="text-sm font-semibold text-text">
            Zadnji batchevi
          </span>
        </div>
        <div className="divide-y divide-text-muted/15">
          {batches === null ? (
            <div className="p-4 text-sm text-text-muted">Učitavam…</div>
          ) : batches.length === 0 ? (
            <div className="p-4 text-sm text-text-muted">
              Još nema isporučenih batcheva.
            </div>
          ) : (
            batches.slice(0, 14).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 p-3 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-mono text-text">{b.batch_date}</span>
                  <span className="ml-3 text-text-muted">
                    {b.new_count}n · {b.rotated_count}r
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

      {/* ── Build status footnote ─────────────────────────────── */}
      <div className="text-xs text-text-muted">
        <span className="font-mono">v0.2</span> · cards live · scrapers +
        cron in flight · prvi automatski batch ~2026-05-22
      </div>
    </div>
  );
}

// ─── ClinicCard ────────────────────────────────────────────────────

function ClinicCard({
  clinic,
  rank,
}: {
  clinic: OwnerRadarClinic;
  rank: number;
}) {
  const [dmOpen, setDmOpen] = useState(rank === 1); // expand top-ranked by default
  const [copied, setCopied] = useState(false);

  function copyDm() {
    if (!clinic.dm_draft) return;
    navigator.clipboard.writeText(clinic.dm_draft).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const channel = clinic.recommended_channel ?? clinic.preferred_channel;
  const ChannelIcon =
    channel === "ig_dm"
      ? MessageCircle
      : channel === "linkedin"
        ? AtSign
        : channel === "email"
          ? Mail
          : Phone;

  const ownerTitle =
    clinic.owner_titles && clinic.owner_titles.length > 0
      ? clinic.owner_titles.join(" ") + " "
      : "";
  const fullOwner = clinic.owner_name
    ? `${ownerTitle}${clinic.owner_name}`
    : "vlasnik nepoznat";

  const igFlagged = clinic.flagged_fields.includes("ig_handle_personal");

  return (
    <div className="rounded-lg border border-amber-400/30 bg-bg-card/50 p-3 sm:p-4">
      {/* Header row: rank · score · clinic name */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/10">
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300/80">
              #{rank}
            </span>
            <span className="text-base font-bold text-amber-200">
              {clinic.composite_score ?? "—"}
            </span>
          </div>
          <div className="min-w-0">
            <h4 className="text-base font-semibold text-text">
              {clinic.clinic_name}
            </h4>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-text-dim">
              {clinic.city && (
                <span className="flex items-center gap-1">
                  <MapPin size={12} />
                  {clinic.city}
                </span>
              )}
              <span>·</span>
              <span>{fullOwner}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded border border-text-muted/30 bg-bg-card/60 px-2 py-1 text-text-dim">
            {packageLabel(clinic.recommended_package)}
          </span>
        </div>
      </div>

      {/* Score breakdown */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded border border-text-muted/20 bg-bg/40 px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">
            Value
          </div>
          <div className="text-sm font-semibold text-text">
            {clinic.value_score?.toFixed(1) ?? "—"}
            <span className="text-[10px] text-text-muted">/10</span>
          </div>
        </div>
        <div className="rounded border border-text-muted/20 bg-bg/40 px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">
            Reach
          </div>
          <div className="text-sm font-semibold text-text">
            {clinic.reachability_score?.toFixed(1) ?? "—"}
            <span className="text-[10px] text-text-muted">/10</span>
          </div>
        </div>
        <div className="rounded border border-text-muted/20 bg-bg/40 px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">
            Pain
          </div>
          <div className="text-sm font-semibold text-text">
            {clinic.pain_score?.toFixed(1) ?? "—"}
            <span className="text-[10px] text-text-muted">/10</span>
          </div>
        </div>
      </div>

      {/* Outreach hook signals */}
      {clinic.outreach_hook && (
        <div className="mt-3 rounded border border-amber-500/20 bg-amber-500/5 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-amber-300">
            Homework signals
          </div>
          <div className="mt-1 text-sm text-text">{clinic.outreach_hook}</div>
        </div>
      )}

      {/* Top pains */}
      {clinic.top_pains && clinic.top_pains.length > 0 && (
        <div className="mt-2">
          <div className="text-[10px] uppercase tracking-wider text-text-muted">
            Top boli
          </div>
          <ul className="mt-1 space-y-0.5">
            {clinic.top_pains.slice(0, 3).map((p, i) => (
              <li key={i} className="text-xs text-text-dim">
                · {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Channel + IG handle */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="flex items-center gap-1.5 rounded border border-text-muted/30 bg-bg/40 px-2 py-1 text-text-dim">
          <ChannelIcon size={12} />
          {channel ?? "n/a"}
        </span>
        {clinic.ig_handle_personal && (
          <span
            className={`flex items-center gap-1 rounded border px-2 py-1 ${
              igFlagged || !clinic.ig_handle_verified
                ? "border-amber-500/50 bg-amber-500/10 text-amber-200"
                : "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            {(igFlagged || !clinic.ig_handle_verified) && (
              <AlertTriangle size={11} />
            )}
            {clinic.ig_handle_personal}
            {(igFlagged || !clinic.ig_handle_verified) && (
              <span className="text-[10px]">· ZA PROVJERU</span>
            )}
          </span>
        )}
      </div>

      {/* Flagged warning */}
      {clinic.flagged_fields && clinic.flagged_fields.length > 0 && (
        <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-200/80">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          <span>
            {clinic.flagged_fields.length} polja za provjeru:{" "}
            {clinic.flagged_fields.slice(0, 5).join(", ")}
            {clinic.flagged_fields.length > 5 && "…"}
          </span>
        </div>
      )}

      {/* DM draft (expandable) */}
      {clinic.dm_draft && (
        <div className="mt-3 rounded border border-text-muted/30 bg-bg/60">
          <button
            onClick={() => setDmOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted transition-colors hover:text-text"
          >
            <span className="flex items-center gap-1.5">
              <Sparkles size={12} className="text-amber-300" />
              DM draft
            </span>
            {dmOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {dmOpen && (
            <div className="border-t border-text-muted/20 px-3 py-3">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-text">
                {clinic.dm_draft}
              </p>
              <button
                onClick={copyDm}
                className={`mt-3 flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                  copied
                    ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400 hover:bg-amber-500/20"
                }`}
              >
                {copied ? (
                  <>
                    <Check size={14} /> Kopirano
                  </>
                ) : (
                  <>
                    <Copy size={14} /> Kopiraj DM
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
