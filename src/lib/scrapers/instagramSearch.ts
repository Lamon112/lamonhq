/**
 * Instagram native search — resolve a clinic OWNER's PERSONAL IG handle.
 *
 * Owner Radar targets the owner's personal Instagram (Leonardo DMs them
 * as "osoba iza agencije koja bira klinike" — premium personal touch).
 * The clinic account is run by staff, so a DM there lands differently.
 * Google does NOT index personal IG profiles well, so name-based Google
 * search misses them. Instagram's OWN search endpoints find them.
 *
 * This module wraps two IG endpoints (the same ones the web app calls):
 *   1. topsearch        — /web/search/topsearch/?query=<name>
 *   2. web_profile_info — /api/v1/users/web_profile_info/?username=<u>
 *
 * The intelligence is `scoreOwnerMatch` — it decides whether a candidate
 * profile is REALLY the dental owner (DMD/dr.med.dent bio, link to the
 * clinic, matching city) vs a namesake (e.g. @marin.petkovic turned out
 * to be a lawyer "mag.iur." — verified manually 2026-05-20).
 *
 * ── EXECUTION MODE (important) ──────────────────────────────────────
 * IG gates these endpoints behind an authenticated session. Two ways to
 * supply it:
 *
 *   A. BROWSER-ASSISTED (recommended, safe): run the fetches from inside
 *      an already-logged-in Instagram tab (the page's own fetch carries
 *      the session). This uses Leonardo's real residential IP + real
 *      session — looks like normal browsing, zero ban risk to the
 *      @lamon.leonardo verified account. The Owner Radar "Resolve IG
 *      handles" flow drives this via the Chrome extension.
 *
 *   B. SERVER-SIDE (optional, RISKY): pass IG_SESSION_COOKIE env so the
 *      cron can resolve handles unattended. IG aggressively blocks
 *      datacenter IPs and may flag the account whose cookie is used —
 *      and that account is Leonardo's 64K verified weapon. Only enable
 *      with a burner account + residential proxy. Defaults OFF; when a
 *      request returns 401/429 the caller must fall back to flagging the
 *      clinic for manual browser-assisted resolution.
 *
 * The fetch layer is injected (`IgFetcher`) so the same logic runs in
 * either mode.
 */

const IG_APP_ID = "936619743392459";

/**
 * Injected fetch. In browser-assisted mode this is just the page's
 * `fetch` (relative URLs resolve against instagram.com, cookies auto-
 * attached). In server mode it's a wrapper that prepends the IG origin
 * and the session cookie header.
 */
export type IgFetcher = (path: string) => Promise<Response>;

export interface IgSearchUser {
  username: string;
  fullName: string;
  isVerified: boolean;
  isPrivate: boolean;
}

export interface IgProfile {
  username: string;
  fullName: string;
  isVerified: boolean;
  isPrivate: boolean;
  followers: number;
  following: number;
  biography: string;
  externalUrl: string | null;
  category: string | null;
}

export type MatchConfidence = "confirmed" | "likely" | "uncertain" | "none";

export interface OwnerIgMatch {
  username: string; // with leading @
  profile: IgProfile;
  confidence: MatchConfidence;
  reasons: string[];
}

// ── Endpoint wrappers ──────────────────────────────────────────────

/** topsearch — returns up to ~8 user candidates for a free-text query. */
export async function searchInstagramUsers(
  query: string,
  fetcher: IgFetcher,
): Promise<IgSearchUser[]> {
  const res = await fetcher(
    `/web/search/topsearch/?query=${encodeURIComponent(query)}`,
  );
  if (!res.ok) {
    throw new IgAuthError(`topsearch ${res.status}`, res.status);
  }
  const data = (await res.json()) as {
    users?: Array<{
      user: {
        username: string;
        full_name: string;
        is_verified: boolean;
        is_private: boolean;
      };
    }>;
  };
  return (data.users ?? []).map((u) => ({
    username: u.user.username,
    fullName: u.user.full_name,
    isVerified: u.user.is_verified,
    isPrivate: u.user.is_private,
  }));
}

/** web_profile_info — full profile incl. bio, used for match scoring. */
export async function getInstagramProfile(
  username: string,
  fetcher: IgFetcher,
): Promise<IgProfile | null> {
  const clean = username.replace(/^@/, "");
  const res = await fetcher(
    `/api/v1/users/web_profile_info/?username=${encodeURIComponent(clean)}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new IgAuthError(`web_profile_info ${res.status}`, res.status);
  }
  const data = (await res.json()) as {
    data?: {
      user?: {
        username: string;
        full_name: string;
        is_verified: boolean;
        is_private: boolean;
        edge_followed_by?: { count: number };
        edge_follow?: { count: number };
        biography?: string;
        external_url?: string | null;
        category_name?: string | null;
      };
    };
  };
  const u = data.data?.user;
  if (!u) return null;
  return {
    username: u.username,
    fullName: u.full_name,
    isVerified: u.is_verified,
    isPrivate: u.is_private,
    followers: u.edge_followed_by?.count ?? 0,
    following: u.edge_follow?.count ?? 0,
    biography: u.biography ?? "",
    externalUrl: u.external_url ?? null,
    category: u.category_name ?? null,
  };
}

// ── Match scoring (the intelligence) ───────────────────────────────

const DENTAL_BIO_SIGNALS = [
  /\bDMD\b/i,
  /\bDDS\b/i,
  /dr\.?\s*med\.?\s*dent/i,
  /doktor\s+dentalne\s+medicine/i,
  /dentaln[ae]\s+medicin/i,
  /stomatolog/i,
  /dentist/i,
  /implantolog/i,
  /ortodon/i,
  /\bzubar\b/i,
  /smile/i,
  /osmijeh/i,
];

// Bios that PROVE it's a different person (different profession).
const NEGATIVE_BIO_SIGNALS = [
  /\bmag\.?\s*iur/i, // lawyer (the @marin.petkovic namesake)
  /\bdipl\.?\s*ing/i,
  /nogometa[šs]|footballer|soccer/i,
  /student\b/i,
  /travel|putovanj/i,
];

/**
 * Score whether a profile is the dental owner. Pure — no network.
 *
 * @param ctx.ownerName     full name as we have it ("Marin Petković")
 * @param ctx.clinicHandle  clinic IG handle without @ ("poliklinika_petkovic")
 *                          — bio that links to it is a strong confirm
 * @param ctx.city          clinic city for a soft location match
 */
export function scoreOwnerMatch(
  profile: IgProfile,
  ctx: { ownerName: string; clinicHandle?: string | null; city?: string | null },
): { confidence: MatchConfidence; reasons: string[] } {
  const reasons: string[] = [];
  const bio = profile.biography ?? "";

  // Hard negative — bio proves different profession → reject outright.
  const neg = NEGATIVE_BIO_SIGNALS.find((re) => re.test(bio));
  if (neg) {
    return {
      confidence: "none",
      reasons: [`bio ukazuje na drugu profesiju (${neg.source})`],
    };
  }

  let score = 0;

  // Full-name match (normalize diacritics + case)
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  if (norm(profile.fullName) === norm(ctx.ownerName)) {
    score += 2;
    reasons.push("puno ime exact match");
  } else if (
    norm(profile.fullName).includes(norm(ctx.ownerName.split(" ")[0])) &&
    norm(profile.fullName).includes(
      norm(ctx.ownerName.split(" ").slice(-1)[0]),
    )
  ) {
    score += 1;
    reasons.push("ime + prezime match");
  }

  // Dental bio signal — strong confirm
  const dentalHit = DENTAL_BIO_SIGNALS.find((re) => re.test(bio));
  if (dentalHit) {
    score += 3;
    reasons.push(`dental signal u bio (${dentalHit.source})`);
  }

  // Bio links/mentions the clinic handle — strongest confirm
  if (ctx.clinicHandle) {
    const ch = ctx.clinicHandle.replace(/^@/, "");
    if (bio.toLowerCase().includes(ch.toLowerCase())) {
      score += 3;
      reasons.push(`bio linka na kliniku @${ch}`);
    }
  }

  // City mention — soft signal
  if (ctx.city && bio.toLowerCase().includes(ctx.city.toLowerCase())) {
    score += 1;
    reasons.push(`spominje grad ${ctx.city}`);
  }

  // Verified blue check — recognized identity
  if (profile.isVerified) {
    score += 1;
    reasons.push("verified ✓");
  }

  // External URL pointing at a dental domain
  if (
    profile.externalUrl &&
    /dental|dent|stomatolog|smile|poliklinik|ordinacij/i.test(
      profile.externalUrl,
    )
  ) {
    score += 2;
    reasons.push("external URL dental domena");
  }

  // Category from IG business profile
  if (profile.category && /dent|medical|doctor|health/i.test(profile.category)) {
    score += 1;
    reasons.push(`IG kategorija: ${profile.category}`);
  }

  let confidence: MatchConfidence;
  if (score >= 5) confidence = "confirmed";
  else if (score >= 3) confidence = "likely";
  else if (score >= 1) confidence = "uncertain";
  else confidence = "none";

  return { confidence, reasons };
}

/**
 * Orchestrator — search by owner name, fetch each candidate's profile,
 * score, return the best match. Stops early on a "confirmed".
 *
 * Returns null if nothing scored above "none" (caller flags clinic for
 * manual resolution). Throws IgAuthError on 401/429 so the cron can
 * detect a block and degrade to manual.
 */
export async function findOwnerPersonalIg(
  ctx: {
    ownerName: string;
    clinicHandle?: string | null;
    city?: string | null;
    /** extra query terms to disambiguate common names, e.g. "stomatolog" */
    extraQuery?: string;
  },
  fetcher: IgFetcher,
  opts: { maxCandidates?: number; delayMs?: number } = {},
): Promise<OwnerIgMatch | null> {
  const maxCandidates = opts.maxCandidates ?? 6;
  const delayMs = opts.delayMs ?? 1500;

  const query = ctx.extraQuery
    ? `${ctx.ownerName} ${ctx.extraQuery}`
    : ctx.ownerName;
  const candidates = await searchInstagramUsers(query, fetcher);

  let best: OwnerIgMatch | null = null;

  for (const cand of candidates.slice(0, maxCandidates)) {
    // Skip the clinic account itself — we want the personal handle.
    if (
      ctx.clinicHandle &&
      cand.username.toLowerCase() === ctx.clinicHandle.replace(/^@/, "").toLowerCase()
    ) {
      // ...unless it's verified, in which case it IS the recognized
      // identity (Kovač pattern) — score it but note it's clinic-branded.
      if (!cand.isVerified) continue;
    }

    const profile = await getInstagramProfile(cand.username, fetcher);
    if (!profile) continue;

    const { confidence, reasons } = scoreOwnerMatch(profile, ctx);
    if (confidence === "none") continue;

    const match: OwnerIgMatch = {
      username: `@${profile.username}`,
      profile,
      confidence,
      reasons,
    };

    // Keep the highest-confidence match
    if (!best || rankConfidence(confidence) > rankConfidence(best.confidence)) {
      best = match;
    }
    // Short-circuit on a confirmed hit
    if (confidence === "confirmed") break;

    // polite delay between profile fetches (rate-limit hygiene)
    if (delayMs > 0) await sleep(delayMs);
  }

  return best;
}

function rankConfidence(c: MatchConfidence): number {
  return { none: 0, uncertain: 1, likely: 2, confirmed: 3 }[c];
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ── Fetcher factories ──────────────────────────────────────────────

/**
 * Server-side fetcher using a session cookie from env. RISKY — see the
 * module header. Returns a fetcher that hits instagram.com with the
 * cookie + app-id headers. Throws if IG_SESSION_COOKIE is missing.
 */
export function serverIgFetcher(sessionCookie?: string): IgFetcher {
  const cookie = sessionCookie ?? process.env.IG_SESSION_COOKIE;
  if (!cookie) {
    throw new Error(
      "IG_SESSION_COOKIE not set — server-side IG search disabled. Use browser-assisted mode.",
    );
  }
  return (path: string) =>
    fetch(`https://www.instagram.com${path}`, {
      headers: {
        "x-ig-app-id": IG_APP_ID,
        "x-requested-with": "XMLHttpRequest",
        cookie,
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        accept: "application/json",
      },
    });
}

/** Thrown on 401/429 so callers can detect a block and degrade. */
export class IgAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "IgAuthError";
    this.status = status;
  }
}
