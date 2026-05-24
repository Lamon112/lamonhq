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
  ExternalLink,
  Globe,
  Building2,
  User as UserIcon,
  Star,
  TrendingUp,
  Send,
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
  isToday: boolean;
}

export function OwnerRadarPanel() {
  const [batches, setBatches] = useState<BatchSummary[] | null>(null);
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [contacted, setContacted] = useState<OwnerRadarClinic[] | null>(null);
  const [tab, setTab] = useState<"radar" | "javljeni">("radar");

  async function refresh() {
    try {
      const [listRes, todayRes, contactedRes] = await Promise.all([
        fetch("/api/owner-radar/batches").then((r) => r.json()),
        fetch("/api/owner-radar/today").then((r) => r.json()),
        fetch("/api/owner-radar/contacted").then((r) => r.json()),
      ]);
      setBatches(listRes.batches ?? []);
      setToday(todayRes ?? null);
      setContacted(contactedRes.clinics ?? []);
    } catch {
      setBatches([]);
      setToday({ ok: false, batch: null, clinics: [], isToday: false });
      setContacted([]);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  // Mark a clinic's outreach status, then refresh both lists so it moves
  // between "Radar" and "Javljeni vlasnici".
  async function markStatus(clinicId: string, status: string) {
    try {
      await fetch("/api/owner-radar/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinicId, outreach_status: status }),
      });
    } finally {
      refresh();
    }
  }

  const CONTACTED_SET = new Set([
    "sent",
    "replied",
    "booked",
    "lost",
    "do_not_contact",
  ]);
  const todayHasBatch = !!today?.batch;
  // Active radar = today's batch minus anyone already contacted (moved to Javljeni).
  const radarClinics = (today?.clinics ?? []).filter(
    (c) => !CONTACTED_SET.has(c.outreach_status),
  );
  const javljeniClinics = contacted ?? [];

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

      {/* ── Latest batch summary ─────────────────────────────── */}
      <div className="rounded-lg border border-text-muted/30 bg-bg-card/40 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Clock size={16} className="text-text-muted" />
          <span className="text-sm font-semibold text-text">
            {today?.isToday ? "Današnji batch" : "Zadnji batch"}
          </span>
          {today?.batch && (
            <>
              <span className="font-mono text-xs text-text-muted">
                {today.batch.batch_date}
              </span>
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
            ⏳ Još nema nijednog batcha. Cron pokreće u 06:00 Zagreb, ili
            pokreni ručno preko run-batch.
          </div>
        ) : !today.isToday ? (
          <div className="mt-2 text-xs text-text-muted">
            Novi batch stiže danas u 06:00 (cron). Ovo su zadnji
            pripremljeni kandidati.
          </div>
        ) : null}
      </div>

      {/* ── Tabs: Radar vs Javljeni vlasnici ──────────────────── */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("radar")}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
            tab === "radar"
              ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
              : "border-text-muted/30 bg-bg-card/40 text-text-muted hover:text-text"
          }`}
        >
          Radar{radarClinics.length > 0 ? ` (${radarClinics.length})` : ""}
        </button>
        <button
          onClick={() => setTab("javljeni")}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
            tab === "javljeni"
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
              : "border-text-muted/30 bg-bg-card/40 text-text-muted hover:text-text"
          }`}
        >
          Javljeni vlasnici{javljeniClinics.length > 0 ? ` (${javljeniClinics.length})` : ""}
        </button>
      </div>

      {/* ── Clinic cards ──────────────────────────────────────── */}
      {tab === "radar" ? (
        radarClinics.length > 0 ? (
          <div className="space-y-3">
            {radarClinics.map((c, i) => (
              <ClinicCard
                key={c.id}
                clinic={c}
                rank={i + 1}
                onStatusChange={markStatus}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-text-muted/30 bg-bg-card/40 p-4 text-sm text-text-muted">
            Nema aktivnih kandidata u radaru.
            {javljeniClinics.length > 0 && " Pogledaj „Javljeni vlasnici”."}
          </div>
        )
      ) : javljeniClinics.length > 0 ? (
        <div className="space-y-3">
          {javljeniClinics.map((c, i) => (
            <ClinicCard
              key={c.id}
              clinic={c}
              rank={i + 1}
              onStatusChange={markStatus}
              contacted
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-text-muted/30 bg-bg-card/40 p-4 text-sm text-text-muted">
          Još nisi nikome javio. Označi karticu kao „Poslano” da se pojavi ovdje.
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
  onStatusChange,
  contacted,
}: {
  clinic: OwnerRadarClinic;
  rank: number;
  onStatusChange?: (clinicId: string, status: string) => void;
  contacted?: boolean;
}) {
  const [dmOpen, setDmOpen] = useState(rank === 1 && !contacted); // expand top-ranked in radar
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

      {/* Outreach status + actions ("poslano → Javljeni vlasnici") */}
      {onStatusChange && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge
            status={clinic.outreach_status}
            sentAt={clinic.outreach_sent_at}
          />
          {clinic.outreach_status === "none" ||
          clinic.outreach_status === "drafted" ? (
            <button
              onClick={() => onStatusChange(clinic.id, "sent")}
              className="flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-500/20"
            >
              <Send size={12} /> Označi kao poslano
            </button>
          ) : clinic.outreach_status === "sent" ? (
            <>
              <StatusActionBtn onClick={() => onStatusChange(clinic.id, "replied")}>
                Odgovorili
              </StatusActionBtn>
              <StatusActionBtn onClick={() => onStatusChange(clinic.id, "booked")}>
                Bukirano
              </StatusActionBtn>
              <StatusActionBtn onClick={() => onStatusChange(clinic.id, "lost")}>
                Izgubljeno
              </StatusActionBtn>
            </>
          ) : clinic.outreach_status === "replied" ? (
            <>
              <StatusActionBtn onClick={() => onStatusChange(clinic.id, "booked")}>
                Bukirano
              </StatusActionBtn>
              <StatusActionBtn onClick={() => onStatusChange(clinic.id, "lost")}>
                Izgubljeno
              </StatusActionBtn>
            </>
          ) : null}
        </div>
      )}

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

      {/* Channel + actionable contact links (IG / website / phone / email) */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="flex items-center gap-1.5 rounded border border-text-muted/30 bg-bg/40 px-2 py-1 text-text-dim">
          <ChannelIcon size={12} />
          {channel ?? "n/a"}
        </span>

        {clinic.ig_handle_personal && (
          <a
            href={`https://instagram.com/${clinic.ig_handle_personal.replace(/^@/, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center gap-1 rounded border px-2 py-1 transition-colors hover:brightness-125 ${
              igFlagged || !clinic.ig_handle_verified
                ? "border-amber-500/50 bg-amber-500/10 text-amber-200 hover:border-amber-400"
                : "border-emerald-500/50 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400"
            }`}
            title={
              igFlagged || !clinic.ig_handle_verified
                ? "Otvori IG (handle ZA PROVJERU — provjeri da je pravi vlasnik)"
                : "Otvori vlasnikov IG"
            }
          >
            {(igFlagged || !clinic.ig_handle_verified) && (
              <AlertTriangle size={11} />
            )}
            <span>{clinic.ig_handle_personal}</span>
            <ExternalLink size={10} />
            {(igFlagged || !clinic.ig_handle_verified) && (
              <span className="text-[10px]">· ZA PROVJERU</span>
            )}
          </a>
        )}

        {/* Clinic IG (secondary — distinct from owner's personal IG).
            Shown so Leonardo can see the clinic account even when we
            haven't found the owner's personal handle yet. */}
        {clinic.marketing_signals.clinic_ig_handle && (
          <a
            href={`https://instagram.com/${clinic.marketing_signals.clinic_ig_handle.replace(/^@/, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded border border-text-muted/40 bg-bg/40 px-2 py-1 text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            title="Klinika IG (ne osobni vlasnikov)"
          >
            <MessageCircle size={11} />
            <span>{clinic.marketing_signals.clinic_ig_handle}</span>
            <span className="text-[10px] text-text-muted">· klinika</span>
            {clinic.marketing_signals.clinic_ig_followers && (
              <span className="text-[10px] text-text-muted">
                {(clinic.marketing_signals.clinic_ig_followers / 1000).toFixed(1)}K
              </span>
            )}
            <ExternalLink size={10} />
          </a>
        )}

        {clinic.website && (
          <a
            href={clinic.website.startsWith("http") ? clinic.website : `https://${clinic.website}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded border border-text-muted/40 bg-bg/40 px-2 py-1 text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            title="Otvori web klinike"
          >
            <Globe size={11} />
            <span className="max-w-[120px] truncate">
              {clinic.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </span>
            <ExternalLink size={10} />
          </a>
        )}

        {clinic.linkedin_url && (
          <a
            href={clinic.linkedin_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded border border-blue-400/40 bg-blue-500/10 px-2 py-1 text-blue-200 transition-colors hover:border-blue-300"
            title="Otvori vlasnikov LinkedIn"
          >
            <AtSign size={11} />
            <span>LinkedIn</span>
            <ExternalLink size={10} />
          </a>
        )}

        {clinic.mobile_phone && (
          <a
            href={`tel:${clinic.mobile_phone.replace(/\s+/g, "")}`}
            className="flex items-center gap-1 rounded border border-text-muted/40 bg-bg/40 px-2 py-1 text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            title="Pozovi"
          >
            <Phone size={11} />
            <span>{clinic.mobile_phone}</span>
          </a>
        )}

        {clinic.email && (
          <a
            href={`mailto:${clinic.email}`}
            className="flex items-center gap-1 rounded border border-text-muted/40 bg-bg/40 px-2 py-1 text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            title="Pošalji email"
          >
            <Mail size={11} />
            <span className="max-w-[160px] truncate">{clinic.email}</span>
          </a>
        )}
      </div>

      {/* Find-IG shortcut when owner personal IG isn't yet known.
          Opens Instagram search in a new tab so Leonardo can quickly
          find the right profile without typing. */}
      {!clinic.ig_handle_personal && clinic.owner_name && (
        <div className="mt-2">
          <a
            href={`https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(clinic.owner_name)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 transition-colors hover:border-amber-400"
            title="Otvori Instagram pretragu za vlasnikovo ime"
          >
            <AlertTriangle size={11} />
            <span>Nemam osobni IG — pretraži IG za &quot;{clinic.owner_name}&quot;</span>
            <ExternalLink size={10} />
          </a>
        </div>
      )}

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

      {/* Expandable "Sve detalje" — full profile dump */}
      <DetailsBlock clinic={clinic} />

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

// ─── DetailsBlock ──────────────────────────────────────────────────
// Collapsible "Sve detalje" section that dumps every populated field
// we know about the clinic + owner. Grouped by category (Klinika /
// Vlasnik / Financije / Marketing / Premium signali / Funnel gaps /
// Pain signali) so Leonardo can scan to whatever he cares about.
// Sections with zero populated fields are hidden entirely so the
// card doesn't show 30 empty rows on a low-quality profile.

function DetailsBlock({ clinic: c }: { clinic: OwnerRadarClinic }) {
  const [open, setOpen] = useState(false);

  // Build sections lazily so we can hide empty ones
  const clinicRows = nonEmptyRows([
    ["Pravni naziv", c.legal_name],
    ["OIB", c.oib],
    ["Adresa", c.address],
    ["Kvart / regija", c.district],
    ["Godina osnivanja", c.founded_year],
    ["Broj lokacija", c.locations_count > 1 ? c.locations_count : null],
    ["NKD šifra", c.nkd],
    ["Tip vlasništva", translateOwnership(c.ownership_type)],
    ["ADG portfelj", c.adg_affiliation ? "DA — disqualifier" : null],
  ]);

  const ownerRows = nonEmptyRows([
    ["Dob (procjena)", c.owner_age],
    ["Specijalnost", c.owner_specialty],
    ["Obrazovanje", c.owner_education],
    ["Godine iskustva", c.owner_years_experience],
    ["Titule", c.owner_titles.length > 0 ? c.owner_titles.join(", ") : null],
    ["Drugi vlasnici", c.co_owners.length > 0 ? c.co_owners.join(", ") : null],
    ["Obiteljska tradicija", c.family_tradition ? "DA" : null],
    ["Čime se ponosi", c.owner_proud_of],
    ["Medijska prisutnost", translateMedia(c.media_presence)],
    [
      "Public figure score",
      c.public_figure_score ? `${c.public_figure_score}/10` : null,
    ],
    [
      "Gatekeeper težina",
      c.gatekeeper_difficulty ? `${c.gatekeeper_difficulty}/10` : null,
    ],
  ]);

  const financeRows = nonEmptyRows([
    [
      "Procijenjeni prihod",
      c.revenue_estimate_eur
        ? `€${c.revenue_estimate_eur.toLocaleString("hr-HR")}`
        : null,
    ],
    ["Izvor procjene", c.revenue_source],
    ["Broj zaposlenih", c.employee_count],
    ["Broj doktora", c.doctor_count],
    ["Broj ordinacija", c.rooms_count],
    ["Kreditni rejting", c.credit_rating],
    [
      "Procijenjena dobit",
      c.profit_estimate_eur
        ? `€${c.profit_estimate_eur.toLocaleString("hr-HR")}`
        : null,
    ],
    ["Trend rasta", c.growth_trend],
    ["Revenue tier", c.revenue_tier],
    [
      "Vrijednost računa /god",
      c.estimated_account_value_eur
        ? `€${c.estimated_account_value_eur.toLocaleString("hr-HR")}`
        : null,
    ],
  ]);

  const premiumRows = nonEmptyRows([
    ["Straumann certifikat", c.premium_signals.straumann ? "DA" : null],
    ["Nobel Biocare", c.premium_signals.nobel_biocare ? "DA" : null],
    ["Invisalign status", c.premium_signals.invisalign ? "DA" : null],
    ["Višejezična web", c.premium_signals.multilingual_web ? "DA" : null],
    ["Engleska verzija", c.premium_signals.english_version ? "DA" : null],
    ["Dental turizam", c.premium_signals.dental_tourism ? "DA" : null],
    [
      "Google rating",
      c.premium_signals.google_rating
        ? `${c.premium_signals.google_rating} ⭐ (${c.premium_signals.review_count ?? "?"} recenzija)`
        : null,
    ],
    ["Studije slučaja", c.premium_signals.case_studies ? "DA" : null],
    ["Blog aktivan", c.premium_signals.blog_active ? "DA" : null],
    ["Video / dokumentarac", c.premium_signals.video_documentary ? "DA" : null],
    [
      "Nagrade",
      c.premium_signals.awards && c.premium_signals.awards.length > 0
        ? c.premium_signals.awards.join(", ")
        : null,
    ],
  ]);

  const marketingRows = nonEmptyRows([
    ["Aktivni Meta oglasi", c.marketing_signals.meta_ads_active ? "DA" : null],
    [
      "Meta Ad Library count",
      c.marketing_signals.meta_ad_library_count ?? null,
    ],
    ["Google Ads signali", c.marketing_signals.google_ads ? "DA" : null],
    [
      "IG pratitelji (klinika)",
      c.marketing_signals.ig_followers_clinic ?? null,
    ],
    ["IG broj objava", c.marketing_signals.ig_post_count ?? null],
    ["Ritam objavljivanja", c.marketing_signals.posting_rhythm],
    [
      "Kvaliteta sadržaja",
      c.marketing_signals.content_quality
        ? `${c.marketing_signals.content_quality}/10`
        : null,
    ],
    ["Aktivna akcija", c.marketing_signals.active_promo],
    [
      "Procjena ad spenda /mj",
      c.marketing_signals.ad_spend_estimate_eur
        ? `€${c.marketing_signals.ad_spend_estimate_eur.toLocaleString("hr-HR")}`
        : null,
    ],
    [
      "Marketing zrelost",
      c.marketing_signals.marketing_maturity
        ? `${c.marketing_signals.marketing_maturity}/10`
        : null,
    ],
  ]);

  const funnelRows = nonEmptyRows([
    [
      "Online booking",
      c.funnel_gaps.online_booking === false
        ? "NE — booking gap"
        : c.funnel_gaps.online_booking
          ? "DA"
          : null,
    ],
    [
      "Koraka do bookinga",
      c.funnel_gaps.booking_friction_steps ?? null,
    ],
    [
      "Kontakt metode",
      c.funnel_gaps.contact_methods && c.funnel_gaps.contact_methods.length > 0
        ? c.funnel_gaps.contact_methods.join(", ")
        : null,
    ],
    [
      "Jasnoća CTA",
      c.funnel_gaps.cta_clarity ? `${c.funnel_gaps.cta_clarity}/10` : null,
    ],
    ["Namjenske landing", c.funnel_gaps.landing_pages ?? null],
    ["Radno vrijeme", c.funnel_gaps.hours_of_operation],
    [
      "After-hours gap (sati)",
      c.funnel_gaps.after_hours_gap_hours ?? null,
    ],
    ["Vikend pokrivenost", c.funnel_gaps.weekend_coverage ? "DA" : null],
    [
      "Višejezično javljanje",
      c.funnel_gaps.multilingual_phone === false
        ? "NE — intl gap"
        : c.funnel_gaps.multilingual_phone
          ? "DA"
          : null,
    ],
    [
      "Brzina odgovora (sati)",
      c.funnel_gaps.response_speed_hours ?? null,
    ],
    [
      "Atribucija oglasa",
      c.funnel_gaps.attribution === false
        ? "NE — flying blind"
        : c.funnel_gaps.attribution
          ? "DA"
          : null,
    ],
    [
      "Tehnička kvaliteta weba",
      c.funnel_gaps.web_technical_quality
        ? `${c.funnel_gaps.web_technical_quality}/10`
        : null,
    ],
  ]);

  const painRows = nonEmptyRows([
    ["Glavna bol", c.pain_signals.primary_pain],
    ["Sekundarna bol", c.pain_signals.secondary_pain],
    ["Recenzije 'ne javljaju se'", c.pain_signals.reviews_no_answer ?? null],
    ["Recenzije čekanje", c.pain_signals.reviews_wait ?? null],
    [
      "Recepcija preopterećena",
      c.pain_signals.reception_overload ? "DA" : null,
    ],
    ["Konkretan dokaz miss callova", c.pain_signals.missed_calls_evidence],
    [
      "Strani pacijent gap",
      c.pain_signals.intl_patient_gap ? "DA" : null,
    ],
    [
      "Citati iz recenzija",
      c.pain_signals.review_quotes && c.pain_signals.review_quotes.length > 0
        ? c.pain_signals.review_quotes.slice(0, 2).join(" · ")
        : null,
    ],
  ]);

  // If literally nothing populated beyond what's already in the card,
  // don't render the toggle — it'd be a useless empty drawer.
  const hasAnything =
    clinicRows.length +
      ownerRows.length +
      financeRows.length +
      premiumRows.length +
      marketingRows.length +
      funnelRows.length +
      painRows.length >
    0;
  if (!hasAnything) return null;

  return (
    <div className="mt-3 rounded border border-text-muted/30 bg-bg/40">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs uppercase tracking-wider text-text-muted transition-colors hover:text-text"
      >
        <span className="flex items-center gap-1.5">
          <TrendingUp size={12} />
          Sve detalje (100 param)
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <div className="space-y-4 border-t border-text-muted/20 px-3 py-3">
          {clinicRows.length > 0 && (
            <Section icon={Building2} title="Klinika">
              <KvList rows={clinicRows} />
            </Section>
          )}
          {ownerRows.length > 0 && (
            <Section icon={UserIcon} title="Vlasnik">
              <KvList rows={ownerRows} />
            </Section>
          )}
          {financeRows.length > 0 && (
            <Section icon={TrendingUp} title="Financije i veličina">
              <KvList rows={financeRows} />
            </Section>
          )}
          {premiumRows.length > 0 && (
            <Section icon={Star} title="Premium signali">
              <KvList rows={premiumRows} />
            </Section>
          )}
          {marketingRows.length > 0 && (
            <Section icon={Sparkles} title="Marketing zrelost">
              <KvList rows={marketingRows} />
            </Section>
          )}
          {funnelRows.length > 0 && (
            <Section icon={AlertTriangle} title="Funnel gapovi">
              <KvList rows={funnelRows} />
            </Section>
          )}
          {painRows.length > 0 && (
            <Section icon={AlertTriangle} title="Potvrđena bol">
              <KvList rows={painRows} />
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

// Helpers for DetailsBlock
type Row = [string, string | number | null | undefined];

function nonEmptyRows(rows: Row[]): Row[] {
  return rows.filter(
    ([, v]) => v !== null && v !== undefined && v !== "" && v !== 0,
  );
}

function translateOwnership(o: string | null): string | null {
  if (!o) return null;
  return (
    {
      solo: "Solo",
      family: "Obiteljska",
      group: "Grupa",
      corporate: "Korporativno",
    }[o] ?? o
  );
}

function translateMedia(m: string | null): string | null {
  if (!m) return null;
  return (
    {
      none: "Nema",
      sporadic: "Sporadično",
      frequent: "Često u medijima",
      star: "Medijska zvijezda",
    }[m] ?? m
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-text-muted">
        <Icon size={11} className="text-amber-300/80" />
        {title}
      </div>
      {children}
    </div>
  );
}

function KvList({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-3 gap-y-1 text-xs sm:grid-cols-2">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-baseline gap-2">
          <dt className="shrink-0 text-text-muted">{k}:</dt>
          <dd className="min-w-0 break-words text-text">{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

// ─── Outreach status badge + action button ──────────────────────────

function StatusBadge({
  status,
  sentAt,
}: {
  status: string;
  sentAt: string | null;
}) {
  const map: Record<string, { label: string; cls: string }> = {
    none: { label: "novo", cls: "border-text-muted/30 text-text-muted" },
    drafted: { label: "draft", cls: "border-text-muted/40 text-text-dim" },
    sent: {
      label: "poslano",
      cls: "border-amber-400/40 bg-amber-500/10 text-amber-200",
    },
    replied: {
      label: "odgovorili",
      cls: "border-sky-400/40 bg-sky-500/10 text-sky-200",
    },
    booked: {
      label: "bukirano",
      cls: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
    },
    lost: {
      label: "izgubljeno",
      cls: "border-red-400/40 bg-red-500/10 text-red-200",
    },
    do_not_contact: { label: "DNC", cls: "border-red-400/40 text-red-300" },
  };
  const s = map[status] ?? map.none;
  const showDate = sentAt && status !== "none" && status !== "drafted";
  const d = showDate ? new Date(sentAt).toLocaleDateString("hr-HR") : null;
  return (
    <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>
      {s.label}
      {d ? ` · ${d}` : ""}
    </span>
  );
}

function StatusActionBtn({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded border border-text-muted/40 bg-bg/40 px-2.5 py-1 text-xs text-text-dim transition-colors hover:border-gold/50 hover:text-text"
    >
      {children}
    </button>
  );
}
