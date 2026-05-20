"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Cable, ChevronDown, ChevronUp, Database, LogOut, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { signOut } from "@/app/actions/auth";
import { formatEuro } from "@/lib/format";
import type { HQStats } from "@/lib/queries";
import type { XpStats } from "@/lib/xp";
import { PlayerLevel } from "./PlayerLevel";

/**
 * localStorage key for the collapsible extras (briefing + PlayerLevel +
 * Goal) panel. Default OPEN; user clicks chevron to collapse.
 * Leonardo 2026-05-20: wants to be able to hide the "stats prica"
 * (briefing/level/goal) and only see the resource tiles + rooms.
 */
const EXTRAS_KEY = "hq-extras-visible";

interface ResourceBarProps {
  stats: HQStats;
  xp: XpStats;
  user: {
    email: string | null;
    fullName: string | null;
    avatarUrl: string | null;
  };
  /**
   * Slot rendered inline after the stat tiles, before PlayerLevel.
   * Used to host the compact DailyBriefingButton so the briefing lives
   * in the resource bar instead of a separate full-width row.
   */
  inlineSlot?: ReactNode;
}

export function ResourceBar({ stats, xp, user, inlineSlot }: ResourceBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Default true (extras visible). Hydration-safe: render server with
  // default, swap to localStorage value on mount.
  const [extrasOpen, setExtrasOpen] = useState(true);

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(EXTRAS_KEY);
      if (v === "0") setExtrasOpen(false);
    } catch {
      // ignore — private mode / quota
    }
  }, []);

  function toggleExtras() {
    setExtrasOpen((open) => {
      const next = !open;
      try {
        window.localStorage.setItem(EXTRAS_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const progress = Math.min((stats.mrrCents / stats.goalTargetCents) * 100, 100);

  /*
   * Per the b2b/b2c-split memory rule, MRR is shown as TWO separate
   * tiles — Plima (B2B clinics, target €30K/mj M6) and Skool (B2C
   * SideHustle™, target €5K/mj M6). Combined target = €35K/mj.
   *
   * Skool MRR is hardcoded to €2.6K as of 2026-05-14 baseline; v2
   * wires live Stripe/Skool API once we figure out platform access.
   */
  const SKOOL_MRR_CENTS = 260000; // €2,600 baseline, update via memory + redeploy until live API
  const SKOOL_MRR_TARGET_CENTS = 500000; // €5,000 M6 target

  const tiles = [
    {
      label: "Plima MRR",
      value: formatEuro(stats.mrrCents, { compact: true }),
      delta:
        stats.monthlyDeltaCents > 0
          ? `+${formatEuro(stats.monthlyDeltaCents)} ovaj mj`
          : `B2B · ${stats.activeClients} klijenata`,
      emoji: "💰",
    },
    {
      label: "Skool MRR",
      value: formatEuro(SKOOL_MRR_CENTS, { compact: true }),
      delta: `B2C · cilj ${formatEuro(SKOOL_MRR_TARGET_CENTS, { compact: true })}`,
      emoji: "🎓",
    },
    {
      label: "Active",
      value: stats.activeClients.toString(),
      delta:
        stats.newClientsThisMonth > 0
          ? `+${stats.newClientsThisMonth} ovaj mj`
          : "klijenata",
      emoji: "👥",
    },
    {
      label: "Leads",
      value: stats.totalLeads.toString(),
      delta: `Hot: ${stats.hotLeads}`,
      emoji: "📥",
    },
    {
      label: "Today out",
      value: stats.outreachToday.toString(),
      delta: "outreach danas",
      emoji: "📤",
    },
  ];

  return (
    <header className="hq-classic-only sticky top-0 z-40 border-b border-border-strong bg-bg-elevated/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-2.5 sm:px-4 sm:py-3 lg:flex-row lg:items-center lg:gap-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 lg:justify-start">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-gold/40 bg-gold/10 text-gold">
              <span className="text-lg font-bold">L</span>
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-wide text-text">
                LAMON <span className="text-gold">HQ</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-text-muted">
                Agency Operations
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Collapse / expand briefing + level + goal extras.
                Visible at every breakpoint; chevron flips on toggle. */}
            <button
              onClick={toggleExtras}
              aria-expanded={extrasOpen}
              aria-controls="hq-extras"
              title={extrasOpen ? "Sakrij briefing, level i goal" : "Prikaži briefing, level i goal"}
              className="flex h-9 items-center gap-1 rounded-md border border-border bg-bg-card px-2.5 text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            >
              {extrasOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span className="text-[10px] uppercase tracking-[0.2em]">
                {extrasOpen ? "Hide" : "Show"}
              </span>
            </button>

            {/* Account button moves up next to logo on mobile so it stays
                reachable without scrolling through all the tiles. */}
            <div className="relative lg:hidden">
              <button
                onClick={() => setMenuOpen((s) => !s)}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-bg-card text-text-dim transition-colors hover:border-gold/50 hover:text-text"
                aria-label="Account menu"
              >
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName ?? user.email ?? ""}
                    className="h-full w-full rounded-md object-cover"
                  />
                ) : (
                  <User size={16} />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-1 lg:flex-wrap lg:gap-3">
          {tiles.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-2 rounded-lg border border-border bg-bg-card/60 px-2.5 py-2 sm:gap-3 sm:px-3 lg:min-w-[140px] lg:flex-1"
              data-resource-tile={s.label.toLowerCase().replace(" ", "-")}
            >
              <span className="text-lg sm:text-xl">{s.emoji}</span>
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] uppercase tracking-wider text-text-muted">
                  {s.label}
                </div>
                <div className="truncate text-base font-semibold text-text">
                  {s.value}
                </div>
                {s.delta && (
                  <div className="truncate text-[10px] text-text-dim">
                    {s.delta}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          <AnimatePresence initial={false}>
            {inlineSlot && extrasOpen ? (
              <motion.div
                key="briefing-slot"
                initial={{ opacity: 0, y: -8, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ delay: tiles.length * 0.05 }}
                className="col-span-2 flex overflow-hidden sm:col-span-3 lg:col-span-1 lg:min-w-[140px] lg:flex-1"
              >
                {inlineSlot}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {extrasOpen && (
            <motion.div
              id="hq-extras"
              key="hq-extras"
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex flex-col gap-2 overflow-hidden lg:flex-row lg:items-center lg:gap-3"
            >
              <PlayerLevel stats={xp} />

              <div className="flex flex-col gap-1.5 rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 sm:px-4 lg:min-w-[200px]">
                <div className="flex items-baseline justify-between text-[10px] uppercase tracking-wider">
                  <span className="text-text-muted">Goal · 30K€/mj</span>
                  <span className="text-gold font-semibold">
                    {progress.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 1.2, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-gold-dim to-gold-bright"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop account button — mobile version lives next to the logo. */}
        <div className="relative hidden lg:block">
          <button
            onClick={() => setMenuOpen((s) => !s)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-bg-card text-text-dim transition-colors hover:border-gold/50 hover:text-text"
            aria-label="Account menu"
          >
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt={user.fullName ?? user.email ?? ""}
                className="h-full w-full rounded-md object-cover"
              />
            ) : (
              <User size={16} />
            )}
          </button>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute right-0 top-12 z-50 w-56 rounded-lg border border-border bg-bg-elevated p-1 shadow-xl"
            >
              <div className="border-b border-border px-3 py-2 text-xs">
                <div className="font-medium text-text">
                  {user.fullName ?? "Logged in"}
                </div>
                <div className="text-text-muted">{user.email}</div>
              </div>
              <Link
                href="/import"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
              >
                <Database size={14} />
                Import iz Notion-a
              </Link>
              <Link
                href="/integrations"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
              >
                <Cable size={14} />
                Integracije (Calendly)
              </Link>
              <form action={signOut}>
                <button
                  type="submit"
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
                >
                  <LogOut size={14} />
                  Odjava
                </button>
              </form>
            </motion.div>
          )}
        </div>
      </div>

      {/* Mobile account menu overlay — shown when the in-logo-row button
          toggles menuOpen. Positioned as a full-screen sheet that drops
          from below the header so we don't fight z-index against the
          tiles. */}
      {menuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute right-3 top-[60px] z-50 w-56 rounded-lg border border-border bg-bg-elevated p-1 shadow-xl lg:hidden"
        >
          <div className="border-b border-border px-3 py-2 text-xs">
            <div className="font-medium text-text">
              {user.fullName ?? "Logged in"}
            </div>
            <div className="text-text-muted">{user.email}</div>
          </div>
          <Link
            href="/import"
            onClick={() => setMenuOpen(false)}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
          >
            <Database size={14} />
            Import iz Notion-a
          </Link>
          <Link
            href="/integrations"
            onClick={() => setMenuOpen(false)}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
          >
            <Cable size={14} />
            Integracije (Calendly)
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-text-dim transition-colors hover:bg-bg-card hover:text-text"
            >
              <LogOut size={14} />
              Odjava
            </button>
          </form>
        </motion.div>
      )}
    </header>
  );
}
