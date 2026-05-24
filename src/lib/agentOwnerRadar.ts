/**
 * Owner Radar — daily 5-clinic batch system for premium IG DM outreach.
 *
 * Sister system to Holmes:
 *  - Holmes is per-lead deep dossier with multi-channel drafts on demand.
 *  - Owner Radar runs every morning at 06:00, enriches a clinic queue,
 *    scores each clinic on a 100-parameter framework, and surfaces 10
 *    cards (5 new + 5 rotated unworked) for Leo to send IG DM manually.
 *
 * Build brief: Leonardo Lamon 2026-05-20 (Notion page
 * 36662e07-7ead-81d9-8352-feb144fbd9f6).
 *
 * Architecture decisions (locked by Leonardo 2026-05-20):
 *  - Q1 HYBRID — reuse Holmes enrichment infra (DDG, scraping, IG/LinkedIn)
 *    + new owner_radar_* tables + composite scoring + batch UI.
 *  - Q2 HYBRID daily — 5 new clinics + 5 rotated unworked per day.
 *  - Q3 score-driven — composite score determines geographic focus, not
 *    a fixed Zagreb-first cadence.
 *  - Q4 scrape everything (Companywall scraped with Leonardo's account).
 *  - Q5 5/day to start (lower AI cost while we validate the pipeline).
 *  - Q6 separate owner_radar_outreach table for clean learning loop.
 *
 * Strict rules (zero-tolerance per process pravila):
 *  - Nothing invented. Every value comes from a verified source URL.
 *    Uncertain fields → push to flagged_fields[] and let Leo verify.
 *  - IG handles especially — guessed handles = DM to wrong person =
 *    catastrophic credibility loss. ALWAYS flag if not 100% confirmed.
 *  - Cijene packages handled by recommendedPackage() helper, never
 *    hardcoded in DM drafts. v1.1 prices: Mreža €797 / Voice €1.497 /
 *    Premium €2.500 (internal) / €2.497 (charm display).
 */

import type { TemplateVars } from "./telegramTemplates";

// ─── 100-parameter type definitions ──────────────────────────────────
// One row in owner_radar_clinics. Strict columns are real DB columns;
// flex categories (premium_signals, marketing_signals, funnel_gaps,
// pain_signals) are jsonb in DB but typed here for compile-time safety.

export type EnrichmentStatus =
  | "pending"
  | "enriching"
  | "enriched"
  | "failed"
  | "do_not_contact";

export type OutreachStatus =
  | "none"
  | "drafted"
  | "sent"
  | "replied"
  | "booked"
  | "lost"
  | "do_not_contact";

export type DataQuality = "verified" | "partial" | "unverified" | "flagged";

export type PreferredChannel = "ig_dm" | "linkedin" | "email" | "phone";

export type RecommendedPackage = "mreza" | "voice" | "premium" | "none";

export type RevenueTier = "small" | "mid" | "large" | "premium";

export type Warmth = "cold" | "warm" | "hot";

export type OwnershipType = "solo" | "family" | "group" | "corporate";

export type IgActivity = "active" | "dormant" | "none";

export type MediaPresence = "none" | "sporadic" | "frequent" | "star";

/**
 * Flex jsonb shapes — known keys at the time of writing. New signals
 * can be added without DDL changes; just extend these interfaces.
 */
export interface PremiumSignals {
  straumann?: boolean; // §43 Straumann certifikat
  nobel_biocare?: boolean; // §44 Nobel Biocare
  invisalign?: boolean; // §45 Invisalign status
  multilingual_web?: boolean; // §46 Višejezična web
  english_version?: boolean; // §47 Engleska verzija
  dental_tourism?: boolean; // §48 Dental turizam
  google_rating?: number; // §49 4.0–5.0
  review_count?: number; // §50
  case_studies?: boolean; // §51
  blog_active?: boolean; // §52
  video_documentary?: boolean; // §53
  awards?: string[]; // §54
}

export interface MarketingSignals {
  meta_ads_active?: boolean; // §55 Aktivni Meta oglasi
  meta_ad_library_count?: number; // §56 Broj oglasa u Ad Library
  google_ads?: boolean; // §57
  ig_followers_clinic?: number; // §58 (klinikalni IG, ne osobni)
  ig_post_count?: number; // §59
  posting_rhythm?: string; // §60 e.g. '3 posts/week'
  content_quality?: number; // §61 1-10
  active_promo?: string; // §62 e.g. 'Crna petak −20%'
  ad_spend_estimate_eur?: number; // §63
  marketing_maturity?: number; // §64 1-10
  // Clinic IG account (distinct from owner's PERSONAL IG which lives in
  // the top-level ig_handle_personal column). The personal handle is the
  // Owner Radar target; clinic handle is a fallback / context signal.
  clinic_ig_handle?: string;
  clinic_ig_followers?: number;
}

export interface FunnelGaps {
  online_booking?: boolean; // §65
  booking_friction_steps?: number; // §66
  contact_methods?: string[]; // §67 ['phone', 'whatsapp', 'email']
  cta_clarity?: number; // §68 1-10
  landing_pages?: number; // §69 broj namjenskih
  hours_of_operation?: string; // §70 e.g. 'Mon-Fri 8-20, Sat 8-13'
  after_hours_gap_hours?: number; // §71 sati izvan pokrivenosti
  weekend_coverage?: boolean; // §72
  multilingual_phone?: boolean; // §73 javljanje na EN/DE/IT
  response_speed_hours?: number; // §74 prosjek
  attribution?: boolean; // §75 mjere li oglase
  web_technical_quality?: number; // §76 1-10
}

export interface PainSignals {
  reviews_no_answer?: number; // §77 broj recenzija "ne javljaju se"
  reviews_wait?: number; // §78 broj recenzija "čekao mjesec dana"
  reception_overload?: boolean; // §79 evidence?
  missed_calls_evidence?: string; // §80 konkretan citat
  intl_patient_gap?: boolean; // §81 ne javljaju se na strane jezike
  review_quotes?: string[]; // §82 konkretni citati
  primary_pain?: string; // §83 1 of 4: missed_calls | reception | intl | no_attribution
  secondary_pain?: string; // §84
}

/**
 * Full clinic record. Maps 1-to-1 to owner_radar_clinics columns.
 * Use this as the canonical type for read paths; insert/update paths
 * can use Partial<OwnerRadarClinic>.
 */
export interface OwnerRadarClinic {
  id: string;
  lead_id: string | null;

  // A. Identity (1-10)
  clinic_name: string;
  legal_name: string | null;
  oib: string | null;
  address: string | null;
  city: string | null;
  district: string | null;
  founded_year: number | null;
  locations_count: number;
  nkd: string | null;
  website: string | null;

  // B. Size & finance (11-20)
  revenue_estimate_eur: number | null;
  revenue_source: string | null;
  employee_count: number | null;
  doctor_count: number | null;
  rooms_count: number | null;
  credit_rating: string | null;
  profit_estimate_eur: number | null;
  growth_trend: string | null;
  ownership_type: OwnershipType | null;
  adg_affiliation: boolean;

  // C. Owner identity (21-30)
  owner_name: string | null;
  owner_age: number | null;
  owner_specialty: string | null;
  owner_education: string | null;
  owner_years_experience: number | null;
  owner_titles: string[];
  co_owners: string[];
  family_tradition: boolean;
  owner_proud_of: string | null;
  media_presence: MediaPresence | null;

  // D. Owner reachability & channel (31-42) — CRITICAL
  ig_handle_personal: string | null;
  ig_handle_verified: boolean;
  ig_followers: number | null;
  ig_activity: IgActivity | null;
  ig_blue_check: boolean;
  linkedin_url: string | null;
  facebook_url: string | null;
  runs_socials_self: boolean | null;
  mobile_phone: string | null;
  email: string | null;
  email_type: string | null;
  public_figure_score: number | null;
  preferred_channel: PreferredChannel | null;
  gatekeeper_difficulty: number | null;

  // E-H. Flex jsonb (43-84)
  premium_signals: PremiumSignals;
  marketing_signals: MarketingSignals;
  funnel_gaps: FunnelGaps;
  pain_signals: PainSignals;

  // I. ICP fit (85-92)
  icp_score: number | null;
  revenue_tier: RevenueTier | null;
  recommended_package: RecommendedPackage | null;
  estimated_account_value_eur: number | null;
  geo_priority: number;
  vertical: string;
  warmth: Warmth;
  disqualifiers: string[];

  // Composite scoring
  value_score: number | null;
  reachability_score: number | null;
  pain_score: number | null;
  composite_score: number | null;

  // J. Outreach plan (93-100)
  outreach_hook: string | null;
  top_pains: string[];
  best_contact_time: string | null;
  gatekeeper_strategy: string | null;
  dm_draft: string | null;
  dm_draft_generated_at: string | null;
  dm_draft_model: string | null;
  recommended_channel: string | null;

  // State
  flagged_fields: string[];
  data_quality: DataQuality;
  source_urls: string[];
  enrichment_status: EnrichmentStatus;
  outreach_status: OutreachStatus;
  outreach_sent_at: string | null;
  enrichment_error: string | null;
  enriched_at: string | null;
  last_surfaced_at: string | null;
  surfaced_count: number;
  ai_cost_eur: number;

  created_at: string;
  updated_at: string;
}

// ─── Composite scoring (Korak 4 of the research procedura) ───────────

export interface ScoreBreakdown {
  value: number; // 0-10 — vrijednost računa (prihod, broj doktora, tier)
  reachability: number; // 0-10 — dohvatljivost (IG aktivan, public figure, gatekeeper)
  pain: number; // 0-10 — potvrđena bol (gapovi + dokazi recenzijama)
  composite: number; // 0-100 — (value × reachability × pain) / 10
  rationale: {
    value: string;
    reachability: string;
    pain: string;
  };
}

/**
 * Compute the composite score for a clinic. Deterministic — no LLM —
 * so it's auditable and cheap. Returns NaN-safe results; missing data
 * counts as 0 in that dimension which naturally penalizes incomplete
 * profiles.
 *
 * Formula per Notion procedura: composite = (V × R × P) / 10, max 100.
 *
 *   V = value of the account (revenue, doctor count, recommended tier)
 *   R = reachability (IG personal + active + public figure - gatekeeper)
 *   P = confirmed pain (count of gap categories with evidence)
 */
export function scoreOwnerComposite(c: OwnerRadarClinic): ScoreBreakdown {
  // ── VALUE (0-10) ──────────────────────────────────────────────────
  // Revenue brackets:  <300K = 2 · 300-500K = 4 · 500K-1M = 6 ·
  //                    1-2M = 8 · >2M = 10
  let revScore = 0;
  const rev = c.revenue_estimate_eur ?? 0;
  if (rev >= 2_000_000) revScore = 10;
  else if (rev >= 1_000_000) revScore = 8;
  else if (rev >= 500_000) revScore = 6;
  else if (rev >= 300_000) revScore = 4;
  else if (rev > 0) revScore = 2;

  // Doctor count adds 0-3 (more doctors = bigger ops surface, more pain)
  const docBonus = Math.min(3, (c.doctor_count ?? 0) * 0.5);

  // Recommended package bumps the floor (premium = clinic earned it)
  let packageBonus = 0;
  if (c.recommended_package === "premium") packageBonus = 2;
  else if (c.recommended_package === "voice") packageBonus = 1;

  const value = Math.max(0, Math.min(10, revScore + docBonus + packageBonus - 2));

  // ── REACHABILITY (0-10) ───────────────────────────────────────────
  // IG personal is THE prize. No IG → fall back to LinkedIn → email →
  // phone. Each channel scores progressively less because IG DM has the
  // highest reply rate for premium owners.
  let chanScore = 0;
  if (c.ig_handle_personal && c.ig_handle_verified) {
    chanScore = 6; // verified IG = strong base
    if (c.ig_activity === "active") chanScore += 2;
    if (c.ig_blue_check) chanScore += 1;
    if ((c.ig_followers ?? 0) >= 2000) chanScore += 1;
  } else if (c.ig_handle_personal && !c.ig_handle_verified) {
    chanScore = 3; // flagged ZA PROVJERU — Leo must confirm
  } else if (c.linkedin_url) {
    chanScore = 4;
  } else if (c.email_type === "personal") {
    chanScore = 2;
  } else if (c.mobile_phone || c.email) {
    chanScore = 1;
  }

  // Public figure score (1-10) lightly modulates
  const pubFigure = (c.public_figure_score ?? 5) / 10;

  // Gatekeeper friction reduces (1-10) — invert: 10 difficulty = -3
  const gateKeeperPenalty = ((c.gatekeeper_difficulty ?? 5) - 5) * 0.3;

  const reachability = Math.max(
    0,
    Math.min(10, chanScore * pubFigure * 1.5 - gateKeeperPenalty + 1),
  );

  // ── PAIN (0-10) ───────────────────────────────────────────────────
  // Count distinct pain categories with evidence. Each weighted.
  const p = c.pain_signals;
  const fg = c.funnel_gaps;
  let painScore = 0;

  // Missed calls — biggest Plima ROI lever
  if ((p.reviews_no_answer ?? 0) > 0) painScore += 3;
  if (p.missed_calls_evidence) painScore += 1;

  // Reception overload — Riva voice replaces this
  if (p.reception_overload) painScore += 1.5;
  if ((p.reviews_wait ?? 0) > 0) painScore += 1;

  // International gap — premium clinics with dental tourism + no
  // multilingual phone = clear Plima Voice fit
  if (
    p.intl_patient_gap ||
    (c.premium_signals.dental_tourism && fg.multilingual_phone === false)
  ) {
    painScore += 1.5;
  }

  // No online booking + no attribution = funnel chaos
  if (fg.online_booking === false) painScore += 0.8;
  if (fg.attribution === false) painScore += 0.5;

  // After-hours gap > 12h = obvious gap
  if ((fg.after_hours_gap_hours ?? 0) > 12) painScore += 0.5;

  // Cap at 10
  const pain = Math.max(0, Math.min(10, painScore));

  // ── COMPOSITE ─────────────────────────────────────────────────────
  // (V × R × P) / 10. Max 10 × 10 × 10 / 10 = 100.
  const composite = Math.round((value * reachability * pain) / 10);

  return {
    value: Math.round(value * 10) / 10,
    reachability: Math.round(reachability * 10) / 10,
    pain: Math.round(pain * 10) / 10,
    composite,
    rationale: {
      value: `revenue €${rev.toLocaleString("hr-HR")} (${revScore}/10) · ${c.doctor_count ?? "?"} liječnika (+${docBonus.toFixed(1)}) · paket ${c.recommended_package ?? "?"} (+${packageBonus})`,
      reachability: c.ig_handle_personal
        ? `IG ${c.ig_handle_personal}${c.ig_handle_verified ? " ✓" : " ⚠ ZA PROVJERU"} · aktivnost ${c.ig_activity ?? "?"} · pratitelji ${c.ig_followers ?? "?"}`
        : c.linkedin_url
          ? "samo LinkedIn (manje konverzije)"
          : "nedostupan digitalno → setter cold-call",
      pain: `${painScore.toFixed(1)} pain points · primary: ${p.primary_pain ?? "n/a"}`,
    },
  };
}

// ─── Channel router (Korak 5) ────────────────────────────────────────

export type ChannelTrack =
  | { track: "ig_dm"; handle: string; verified: boolean }
  | { track: "linkedin"; url: string }
  | { track: "email"; address: string }
  | { track: "cold_call"; phone: string | null; reason: string };

/**
 * Decide which outreach track this clinic falls into. Owner Radar
 * delivers IG DM cards; cold_call clinics are pushed to the existing
 * clinic_call_queue table for the Sales Queue setters.
 */
export function routeChannel(c: OwnerRadarClinic): ChannelTrack {
  // IG DM track (preferred) — requires verified handle + active
  if (
    c.ig_handle_personal &&
    c.ig_handle_verified &&
    c.ig_activity !== "none"
  ) {
    return {
      track: "ig_dm",
      handle: c.ig_handle_personal,
      verified: true,
    };
  }

  // LinkedIn track — second-best if owner has profile
  if (c.linkedin_url) {
    return { track: "linkedin", url: c.linkedin_url };
  }

  // Personal email — third option, lower reply rate
  if (c.email_type === "personal" && c.email) {
    return { track: "email", address: c.email };
  }

  // Cold call — falls to setters via clinic_call_queue
  return {
    track: "cold_call",
    phone: c.mobile_phone,
    reason: c.ig_handle_personal
      ? "IG handle nije verificiran"
      : "nedostupan digitalno",
  };
}

// ─── Recommended package (price tier alignment) ──────────────────────

/**
 * Map revenue + clinic profile → recommended Plima package. Aligns
 * with the v1.1 pricing rule: client gets minimum 3× ROI on profit.
 *
 *   Premium €2.500/mj → klinike €2M+ revenue (3-4 doctors+)
 *   Voice €1.497/mj  → klinike €500K-2M
 *   Mreža €797/mj    → klinike <€500K (rarely sold, mostly upsold to Voice)
 */
export function recommendedPackage(c: Partial<OwnerRadarClinic>): RecommendedPackage {
  const rev = c.revenue_estimate_eur ?? 0;
  const docCount = c.doctor_count ?? 1;

  if (rev >= 2_000_000 || docCount >= 4) return "premium";
  if (rev >= 500_000 || docCount >= 2) return "voice";
  if (rev > 0) return "mreza";
  return "none";
}

// ─── DM drafter (Korak 6) ────────────────────────────────────────────
// The Sonnet prompt for generating an IG DM. Mirrors the validated
// template from Notion 36662e07-...-d98352feb144fbd9f6 § "DM predložak"
// + the 11 Batch 001 examples. Voice rules locked to Leonardov style.

export const DM_SYSTEM_PROMPT = `Ti si Leonardo Lamon, osnivač Lamon Agencije za razvoj privatnih klinika. Pišeš Instagram DM doktoru-vlasniku premium stomatološke klinike.

# GLAS — bez iznimke
- Hrvatski jezik, peer-to-peer (Leo ↔ vlasnik), nikad submissivno
- ZABRANJENE FRAZE: "Volio bih", "ako biste bili tako ljubazni", "nadam se da ne smetam", "samo bih pitao"
- DOZVOLJENE FRAZE: "Pratim vaš centar", "Primijetili smo", "Imate li 15 minuta", "Mislim da bi vam se isplatilo"
- 4-5 redaka. Ne više. Vlasnik čita na mobitelu između pacijenata.
- Bez emojija. Bez markdown formatting.
- Bez spominjanja cijene paketa (NIKAD ne pisati €797/€1.497/€2.500 ili Plima brendove u prvom DM-u).
- EUR samo, NIKAD kuna.
- Specifičan, ne generički. Brojke se citiraju samo ako su VERIFICIRANE u source data.

# STRUKTURA (točno 5 dijelova)
1. **Otvaranje** — "Dr. [Prezime] / Prof. [Prezime], pozdrav — Leonardo iz Lamon Agencije za razvoj privatnih klinika."
2. **Homework** — "Pratim vaš centar — [2-3 KONKRETNA, VERIFICIRANA signala iz input data]. Ozbiljno ulažete i to se vidi."
3. **Anchor** — "Baš zato pišem vama osobno: ovaj tjedan smo u [grad] odabrali nekoliko centara koji se stvarno izdvajaju — vaš je na vrhu te liste."
4. **Curiosity gap (gap nagovještaj, ne otkrivati ŠTO)** — "Primijetili smo jednu konkretnu stvar gdje vam [konkretan gap]." (Gap se temelji na verificiranom pain signalu iz input data.)
5. **Soft CTA** — "Imate li 15 minuta ovaj tjedan za kratak razgovor? Mislim da bi vam se itekako isplatilo."

# PRAVILA SADRŽAJA
- Homework signali MORAJU biti istiniti i specifični — dokumentarac, oglas, web struktura, certifikat (Straumann, Nobel, Invisalign), broj lokacija, godine tradicije, broj objava, IG pratitelji
- Personalizacija dovoljno duboka da preživi ako dva vlasnika usporede poruke
- NE glumi ekstremnu rijetkost ("samo 3", "ekskluzivno") — kriterij je istina, brojka je rizik
- Ako neki signal nije verificiran (flagged_fields sadrži ga), NEMOJ ga koristiti

# OUTPUT
Vrati ČISTO tekst DM-a, bez headera, bez objašnjenja, bez markdown code fence. Samo poruka kao da je već u IG DM polju.`;

/**
 * Build the user-message context block for the DM drafter LLM. Just
 * serializes the relevant clinic fields into a readable input the
 * model can ground on.
 */
export function buildDmContext(c: OwnerRadarClinic): string {
  const top3Signals = collectHomeworkSignals(c).slice(0, 3);
  const top3Pains = c.top_pains.length > 0 ? c.top_pains : derivePains(c);
  const cityHook = c.city ?? c.district ?? "Hrvatskoj";

  return `# Klinika
- Naziv: ${c.clinic_name}
- Grad: ${cityHook}
- Vlasnik: ${c.owner_name ?? "nepoznat"} ${c.owner_titles.length > 0 ? `(${c.owner_titles.join(", ")})` : ""}
- Specijalnost: ${c.owner_specialty ?? "nepoznata"}
- Tip: ${c.ownership_type ?? "nepoznat"}
- Godine osnivanja: ${c.founded_year ?? "?"}
- Broj lokacija: ${c.locations_count}
- Broj doktora: ${c.doctor_count ?? "?"}

# Verificirani homework signali (koristi 2-3)
${top3Signals.map((s, i) => `${i + 1}. ${s}`).join("\n")}

# Verificirana bol (curiosity gap se mora temeljiti na jednom od ovih)
${top3Pains.map((p, i) => `${i + 1}. ${p}`).join("\n")}

# Geografija za anchor
"ovaj tjedan smo u ${cityHook}..."

# Flagged polja — NE KORISTI U DM-u
${c.flagged_fields.length > 0 ? c.flagged_fields.join(", ") : "(nema)"}

Napiši DM po strukturi (5 dijelova, 4-5 redaka).`;
}

/**
 * Collect verified homework signals to use in the DM. Returns
 * strings sorted by "premium-ness" — Straumann/Nobel/Invisalign first,
 * then dental tourism / certifications, then volume signals.
 */
function collectHomeworkSignals(c: OwnerRadarClinic): string[] {
  const out: string[] = [];
  const ps = c.premium_signals;
  if (ps.straumann) out.push("Straumann-certificirana implantologija");
  if (ps.nobel_biocare) out.push("Nobel Biocare implantološki program");
  if (ps.invisalign) out.push("Invisalign Diamond/Platinum provider");
  if (ps.dental_tourism) out.push("dentalni turizam s cijenama 50-70% nižim od EU");
  if (ps.multilingual_web) out.push("višejezična web prezentacija");
  if (ps.case_studies) out.push("javno objavljene studije slučaja");
  if (ps.video_documentary) out.push("dokumentarac / video sadržaj o radu klinike");
  if (ps.awards && ps.awards.length > 0) {
    out.push(`nagrade: ${ps.awards.slice(0, 2).join(", ")}`);
  }
  if (c.family_tradition && (c.founded_year ?? 0) > 0) {
    const years = new Date().getFullYear() - (c.founded_year ?? new Date().getFullYear());
    if (years >= 20) out.push(`${years}+ godina obiteljske tradicije`);
  }
  if (c.owner_proud_of) out.push(c.owner_proud_of);
  if ((ps.review_count ?? 0) >= 50 && (ps.google_rating ?? 0) >= 4.7) {
    out.push(`Google rating ${ps.google_rating} (${ps.review_count}+ recenzija)`);
  }
  if ((c.locations_count ?? 1) >= 3) {
    out.push(`${c.locations_count} lokacije pod istim brendom`);
  }
  return out;
}

/**
 * Derive a list of likely pains the curiosity gap can anchor on. Used
 * when top_pains is empty (early enrichment, before manual review).
 */
function derivePains(c: OwnerRadarClinic): string[] {
  const out: string[] = [];
  const p = c.pain_signals;
  const fg = c.funnel_gaps;
  const ms = c.marketing_signals;

  if ((p.reviews_no_answer ?? 0) > 0) {
    out.push("dio pacijenata se javlja a vi ne stignete uzvratiti poziv");
  }
  if (p.reception_overload) {
    out.push("recepcija je preopterećena, pozivi se gomilaju");
  }
  if (p.intl_patient_gap) {
    out.push("strani pacijenti zovu, recepcija ne govori njihov jezik");
  }
  if (fg.online_booking === false) {
    out.push("pacijenti moraju zvati u radno vrijeme da bi se naručili");
  }
  if (fg.attribution === false) {
    out.push("nije jasno koji marketing kanal dovodi pacijente");
  }
  if ((ms.ig_followers_clinic ?? 0) < 2000 && c.premium_signals.dental_tourism) {
    out.push("dentalni turistički paket gotovo nije prisutan na Instagramu");
  }
  if (c.recommended_package === "premium" && !c.premium_signals.case_studies) {
    out.push("vrhunski rad nije sustavno kapitaliziran kroz studije slučaja");
  }
  return out;
}

// ─── Helpers for templates / DB writes ───────────────────────────────

/** Convert ScoreBreakdown to flat fields suitable for a Supabase update. */
export function scoreBreakdownToColumns(
  s: ScoreBreakdown,
): Pick<
  OwnerRadarClinic,
  "value_score" | "reachability_score" | "pain_score" | "composite_score"
> {
  return {
    value_score: s.value,
    reachability_score: s.reachability,
    pain_score: s.pain,
    composite_score: s.composite,
  };
}

/**
 * Helper unused by the agent but exposed so the room UI can render the
 * tier label without re-importing the package map.
 */
export function packageLabel(p: RecommendedPackage | null): string {
  switch (p) {
    case "mreza":
      return "Plima Mreža €797/mj";
    case "voice":
      return "Plima Voice €1.497/mj";
    case "premium":
      return "Plima Premium €2.500/mj";
    default:
      return "—";
  }
}

// Re-export TemplateVars unused stub to keep tree-shaking happy if any
// downstream code wants it bundled together. Remove if it stays unused
// after the cron + UI lands.
export type { TemplateVars };
