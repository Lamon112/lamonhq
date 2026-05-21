/**
 * Owner Radar enrichment orchestrator.
 *
 * Two entry points:
 *   - discoverClinics()  → find NEW premium dental clinics via Places,
 *                          dedupe against the DB, return seed rows.
 *   - enrichClinic()     → fill the 100-param profile for one clinic
 *                          from reliable sources, score it, draft the DM.
 *
 * Source mix (reliability-first):
 *   - Google Places       → rating, review count, address, phone, website
 *   - Direct HTML fetch    → premium-signal keyword detection (Straumann,
 *                            Invisalign, dental turizam, multilingual)
 *   - websiteScraper       → socials + email + phone
 *   - DuckDuckGo           → owner name + LinkedIn (when missing)
 *   - Anthropic Sonnet     → DM draft (DM_SYSTEM_PROMPT)
 *
 * Personal IG resolution is intentionally NOT here — it needs the
 * browser-assisted IG-native search (instagramSearch.ts) to stay safe
 * for @lamon.leonardo. The cron leaves ig_handle_personal null + flags
 * for the resolve-ig step. See that module's header.
 */

import Anthropic from "@anthropic-ai/sdk";
import { searchText } from "@/lib/places";
import { scrapeCompanyWebsite } from "@/lib/websiteScraper";
import { findPersonalLinkedIn } from "@/lib/duckduckgo";
import {
  scoreOwnerComposite,
  scoreBreakdownToColumns,
  recommendedPackage,
  DM_SYSTEM_PROMPT,
  buildDmContext,
  type OwnerRadarClinic,
  type PremiumSignals,
  type MarketingSignals,
  type FunnelGaps,
  type PainSignals,
} from "@/lib/agentOwnerRadar";

const SONNET = "claude-sonnet-4-5";

// City queries for discovery — score-driven geography per Leonardo Q3,
// but we still bias the discovery net toward the priority metros.
const DISCOVERY_QUERIES: Array<{ query: string; city: string; geo: number }> = [
  { query: "privatna stomatološka poliklinika Zagreb", city: "Zagreb", geo: 1 },
  { query: "dentalna poliklinika implantologija Zagreb", city: "Zagreb", geo: 1 },
  { query: "estetska stomatologija Zagreb", city: "Zagreb", geo: 1 },
  { query: "privatna stomatološka poliklinika Rijeka", city: "Rijeka", geo: 2 },
  { query: "dentalni turizam Istra Pula", city: "Pula", geo: 2 },
  { query: "privatna stomatološka poliklinika Split", city: "Split", geo: 3 },
];

export interface DiscoveredClinic {
  clinic_name: string;
  city: string;
  geo_priority: number;
  website: string | null;
  address: string | null;
  mobile_phone: string | null;
  google_rating: number | null;
  review_count: number | null;
  places_id: string | null;
}

/**
 * Discover premium dental clinics via Places. Filters to rating ≥ 4.5
 * with a website (premium signal floor). Dedupes against existing rows
 * by name + a normalized website domain. Returns up to `limit` seeds.
 */
export async function discoverClinics(args: {
  placesApiKey: string;
  existingNames: Set<string>;
  existingDomains: Set<string>;
  limit: number;
}): Promise<DiscoveredClinic[]> {
  const out: DiscoveredClinic[] = [];
  const seen = new Set<string>();

  for (const q of DISCOVERY_QUERIES) {
    if (out.length >= args.limit) break;
    const res = await searchText({
      apiKey: args.placesApiKey,
      textQuery: q.query,
      regionCode: "hr",
      maxResultCount: 20,
    });
    if (!res.ok || !res.places) continue;

    for (const p of res.places) {
      if (out.length >= args.limit) break;
      const name = (p.name ?? "").trim();
      if (!name) continue;

      // Quality floor — premium signal proxy
      if ((p.rating ?? 0) < 4.5) continue;
      if (!p.websiteUri) continue;

      const domain = normalizeDomain(p.websiteUri);
      const nameKey = name.toLowerCase();

      // Dedupe (within this run + against DB)
      if (seen.has(nameKey) || seen.has(domain)) continue;
      if (args.existingNames.has(nameKey)) continue;
      if (domain && args.existingDomains.has(domain)) continue;

      // Heuristic: skip obvious non-private / HZZO-only by name keywords
      if (/dom zdravlja|zavod|klinički bolnički|kbc\b/i.test(name)) continue;

      seen.add(nameKey);
      if (domain) seen.add(domain);

      out.push({
        clinic_name: name,
        city: q.city,
        geo_priority: q.geo,
        website: p.websiteUri ?? null,
        address: p.formattedAddress ?? null,
        mobile_phone: p.internationalPhoneNumber ?? null,
        google_rating: p.rating ?? null,
        review_count: p.userRatingCount ?? null,
        places_id: p.id ?? null,
      });
    }
  }

  return out;
}

export interface EnrichResult {
  patch: Partial<OwnerRadarClinic>;
  aiCostEur: number;
}

/**
 * Enrich a single clinic. Pulls from Places (if website known) + direct
 * HTML keyword scan + website scraper + DDG owner LinkedIn, builds the
 * jsonb signal groups, scores the composite, and drafts the DM.
 *
 * Returns a partial patch suitable for a Supabase update. Does NOT touch
 * ig_handle_personal (resolved separately, browser-assisted).
 */
export async function enrichClinic(
  clinic: OwnerRadarClinic,
  deps: { anthropicKey: string; placesApiKey?: string },
): Promise<EnrichResult> {
  const patch: Partial<OwnerRadarClinic> = {};
  let aiCostEur = 0;

  // ── 1. Premium signals via direct HTML keyword scan ──────────────
  const premium: PremiumSignals = { ...(clinic.premium_signals ?? {}) };
  const marketing: MarketingSignals = { ...(clinic.marketing_signals ?? {}) };
  const funnel: FunnelGaps = { ...(clinic.funnel_gaps ?? {}) };
  const pain: PainSignals = { ...(clinic.pain_signals ?? {}) };

  if (clinic.website) {
    const html = await fetchHtml(clinic.website);
    if (html) {
      const t = html.toLowerCase();
      if (/straumann/.test(t)) premium.straumann = true;
      if (/nobel\s*biocare/.test(t)) premium.nobel_biocare = true;
      if (/invisalign/.test(t)) premium.invisalign = true;
      if (/\b(english|deutsch|italiano|en\/|\/en\b)/.test(t)) {
        premium.multilingual_web = true;
        premium.english_version = true;
      }
      if (/dental\s*tourism|dentalni\s*turizam|zahntourismus/.test(t))
        premium.dental_tourism = true;
      if (/blog/.test(t)) premium.blog_active = true;
      if (/case\s*stud|prije\s*i\s*poslije|before\s*after|smile\s*makeover/.test(t))
        premium.case_studies = true;
      // Funnel gaps
      funnel.online_booking =
        /naruči|book|booking|rezervacij|online termin|zakaži/.test(t);
      // Multilingual phone proxy — if site has EN/DE but no obvious gap note
      funnel.multilingual_phone = premium.multilingual_web ?? false;
    }

    // websiteScraper for socials + email + phone
    const channels = await scrapeCompanyWebsite(clinic.website);
    if (channels) {
      if (!clinic.email && channels.emails && channels.emails.length > 0) {
        patch.email = channels.emails[0];
        patch.email_type = channels.emails[0].match(/info@|kontakt@|ordinacija@/)
          ? "generic_info"
          : "personal";
      }
      if (!clinic.mobile_phone && channels.phones && channels.phones.length > 0) {
        patch.mobile_phone = channels.phones[0];
      }
      // Clinic IG (NOT personal — that's resolved separately)
      if (channels.instagram && channels.instagram.length > 0 && !marketing.clinic_ig_handle) {
        marketing.clinic_ig_handle =
          "@" + channels.instagram[0].replace(/^.*instagram\.com\//, "").replace(/\/$/, "").replace(/^@/, "");
      }
      if (channels.facebook && channels.facebook.length > 0 && !clinic.facebook_url) {
        patch.facebook_url = channels.facebook[0];
      }
      if (
        channels.linkedin_personal &&
        channels.linkedin_personal.length > 0 &&
        !clinic.linkedin_url
      ) {
        patch.linkedin_url = channels.linkedin_personal[0];
      }
    }
  }

  // ── 2. Owner LinkedIn via DDG (if owner known but LinkedIn missing) ─
  if (clinic.owner_name && !clinic.linkedin_url && !patch.linkedin_url) {
    try {
      const li = await findPersonalLinkedIn(clinic.owner_name, clinic.city ?? undefined);
      if (li && li.length > 0) patch.linkedin_url = li[0].url;
    } catch {
      // non-fatal
    }
  }

  // ── 3. Derive pain primary if absent ─────────────────────────────
  if (!pain.primary_pain) {
    if (funnel.online_booking === false) {
      pain.primary_pain = "nema online booking — pacijenti moraju zvati u radno vrijeme";
    } else if (premium.dental_tourism && funnel.multilingual_phone === false) {
      pain.primary_pain = "strani pacijenti zovu, recepcija ne pokriva jezike";
    } else {
      pain.primary_pain = "propušteni pozivi izvan radnog vremena";
    }
  }

  patch.premium_signals = premium;
  patch.marketing_signals = marketing;
  patch.funnel_gaps = funnel;
  patch.pain_signals = pain;

  // ── 4. Recommended package + composite score ─────────────────────
  const pkg = recommendedPackage({ ...clinic, ...patch });
  patch.recommended_package = pkg;

  // Build a merged view for scoring
  const merged: OwnerRadarClinic = {
    ...clinic,
    ...patch,
    premium_signals: premium,
    marketing_signals: marketing,
    funnel_gaps: funnel,
    pain_signals: pain,
  };
  const score = scoreOwnerComposite(merged);
  Object.assign(patch, scoreBreakdownToColumns(score));

  // ── 5. Draft the DM (Sonnet) ─────────────────────────────────────
  try {
    const anthropic = new Anthropic({ apiKey: deps.anthropicKey });
    const msg = await anthropic.messages.create({
      model: SONNET,
      max_tokens: 600,
      system: [
        { type: "text", text: DM_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: buildDmContext(merged) }],
    });
    const block = msg.content.find((b) => b.type === "text");
    const dm = block && block.type === "text" ? block.text.trim() : "";
    if (dm) {
      patch.dm_draft = dm;
      patch.dm_draft_model = SONNET;
      patch.dm_draft_generated_at = new Date().toISOString();
      patch.recommended_channel = "ig_dm";
    }
    // Rough cost: ~600 out + ~800 in tokens of Sonnet ≈ €0.01
    aiCostEur = 0.01;
  } catch {
    // DM draft is non-fatal; clinic still surfaces with profile.
  }

  patch.enrichment_status = "enriched";
  patch.enriched_at = new Date().toISOString();
  patch.data_quality = "partial";

  return { patch, aiCostEur };
}

// ── helpers ────────────────────────────────────────────────────────

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const full = url.startsWith("http") ? url : `https://${url}`;
    const res = await fetch(full, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 200_000); // cap
  } catch {
    return null;
  }
}

function normalizeDomain(url: string | null | undefined): string {
  if (!url) return "";
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
}
