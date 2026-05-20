-- 0035_owner_radar.sql
--
-- Owner Radar — daily 5-clinic batch delivery for premium IG DM outreach.
--
-- Build brief: Leonardo Lamon 2026-05-20 (notion 36662e07-7ead-81d9-8352-feb144fbd9f6).
-- Sister system to Holmes but with structured 100-param framework + composite
-- score + batch cadence. Holmes still drives deep dossier + multi-channel
-- drafting; Owner Radar runs every morning at 06:00, enriches a queue, scores,
-- and surfaces 10 cards (5 new + 5 rotated unworked) for Leo to send IG DM
-- manually.
--
-- Three tables:
--   1. owner_radar_clinics  — one row per clinic, holds the 100-param profile
--                              + composite score + last-surfaced cursor
--   2. owner_radar_batches  — one row per daily batch (date + clinic ids array)
--   3. owner_radar_outreach — per-DM history (drafted/sent/replied/booked) +
--                              Leonardo edit diff for AI learning loop
--
-- Single-tenant RLS (auth.role() = 'authenticated') to match other tables.
-- Add user_id only when we go multi-tenant; for now Leonardo is the sole user.

CREATE TABLE IF NOT EXISTS public.owner_radar_clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Optional FK to existing leads if this clinic is already a lead in the
  -- pipeline. NULL = pure prospect we haven't created a lead row for yet.
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,

  -- ─── A · Clinic identity (params 1-10) ───────────────────────────────
  clinic_name TEXT NOT NULL,
  legal_name TEXT,                          -- d.o.o./obrt full registered name
  oib TEXT,                                  -- 11-digit Croatian tax ID
  address TEXT,
  city TEXT,
  district TEXT,                             -- neighborhood / regija
  founded_year INT,
  locations_count INT DEFAULT 1,
  nkd TEXT,                                  -- NKD2007 economic-activity code
  website TEXT,

  -- ─── B · Size & finance (params 11-20) ──────────────────────────────
  revenue_estimate_eur NUMERIC,
  revenue_source TEXT,                       -- 'companywall' | 'fininfo' | 'estimate'
  employee_count INT,
  doctor_count INT,
  rooms_count INT,
  credit_rating TEXT,
  profit_estimate_eur NUMERIC,
  growth_trend TEXT,                         -- 'growing' | 'flat' | 'declining' | 'unknown'
  ownership_type TEXT,                       -- 'solo' | 'family' | 'group' | 'corporate'
  adg_affiliation BOOLEAN DEFAULT false,    -- ADG portfelj? disqualifier

  -- ─── C · Owner identity (params 21-30) ──────────────────────────────
  owner_name TEXT,
  owner_age INT,                             -- estimate
  owner_specialty TEXT,                      -- implantology, orthodontics, etc
  owner_education TEXT,
  owner_years_experience INT,
  owner_titles TEXT[] DEFAULT '{}',         -- ["dr. sc.", "prof.", "ESCD member"]
  co_owners TEXT[] DEFAULT '{}',
  family_tradition BOOLEAN DEFAULT false,
  owner_proud_of TEXT,                       -- short narrative
  media_presence TEXT,                       -- 'none' | 'sporadic' | 'frequent' | 'star'

  -- ─── D · Owner reachability & channel (params 31-42) — CRITICAL ─────
  ig_handle_personal TEXT,                   -- @handle, ZA PROVJERU if uncertain
  ig_handle_verified BOOLEAN DEFAULT false, -- has Leonardo or the agent confirmed?
  ig_followers INT,
  ig_activity TEXT,                          -- 'active' (last post <30d) | 'dormant' | 'none'
  ig_blue_check BOOLEAN DEFAULT false,
  linkedin_url TEXT,
  facebook_url TEXT,
  runs_socials_self BOOLEAN,
  mobile_phone TEXT,                         -- E.164 format if known
  email TEXT,
  email_type TEXT,                           -- 'personal' | 'reception' | 'generic_info'
  public_figure_score INT CHECK (public_figure_score BETWEEN 1 AND 10),
  preferred_channel TEXT,                    -- 'ig_dm' | 'linkedin' | 'email' | 'phone'
  gatekeeper_difficulty INT CHECK (gatekeeper_difficulty BETWEEN 1 AND 10),

  -- ─── E-H · Flex categories (params 43-84) as JSONB ───────────────────
  -- Stored as jsonb because category schemas evolve faster than DDL
  -- migrations are worth writing. Each is a flat object with known keys
  -- (see TypeScript type in src/lib/agentOwnerRadar.ts) but lets us add
  -- new signals without a migration.
  premium_signals JSONB DEFAULT '{}'::jsonb,     -- straumann, nobel, invisalign, multilingual, dental_tourism, google_rating, review_count, case_studies, blog, video, awards
  marketing_signals JSONB DEFAULT '{}'::jsonb,   -- meta_ads_active, meta_ad_library_count, google_ads, ig_followers_clinic, ig_post_count, posting_rhythm, content_quality, active_promo, ad_spend_estimate, marketing_maturity
  funnel_gaps JSONB DEFAULT '{}'::jsonb,         -- online_booking, booking_friction_steps, contact_methods, cta_clarity, landing_pages, hours_of_operation, after_hours_gap_hours, weekend_coverage, multilingual_phone, response_speed_hours, attribution, web_technical_quality
  pain_signals JSONB DEFAULT '{}'::jsonb,        -- reviews_no_answer, reviews_wait, reception_overload, missed_calls_evidence, intl_patient_gap, review_quotes (array), primary_pain, secondary_pain

  -- ─── I · ICP fit & tier (params 85-92) ──────────────────────────────
  icp_score INT CHECK (icp_score BETWEEN 0 AND 20),         -- Holmes-compatible 0-20
  revenue_tier TEXT,                          -- 'small' (<300K) | 'mid' (300K-1M) | 'large' (1M-2M) | 'premium' (>2M)
  recommended_package TEXT,                   -- 'mreza' | 'voice' | 'premium' | 'none'
  estimated_account_value_eur NUMERIC,        -- annualized at recommended package
  geo_priority INT DEFAULT 5,                 -- 1=top, 10=last (Zagreb=1, Rijeka=2, Split=3 by default)
  vertical TEXT DEFAULT 'dental',
  warmth TEXT DEFAULT 'cold',                 -- 'cold' | 'warm' | 'hot'
  disqualifiers TEXT[] DEFAULT '{}',         -- ['hzzo_only', 'adg', 'no_owner_identified', 'revenue_too_low']

  -- ─── Composite scoring (Korak 4) ────────────────────────────────────
  -- score = (value × reachability × pain) / 10, max 100
  value_score NUMERIC CHECK (value_score BETWEEN 0 AND 10),
  reachability_score NUMERIC CHECK (reachability_score BETWEEN 0 AND 10),
  pain_score NUMERIC CHECK (pain_score BETWEEN 0 AND 10),
  composite_score NUMERIC,                    -- computed; 0-100

  -- ─── J · Outreach plan (params 93-100) ───────────────────────────────
  outreach_hook TEXT,                         -- 2-3 verified signals to lead the DM
  top_pains TEXT[] DEFAULT '{}',             -- top 3 pain anchors for DM
  best_contact_time TEXT,                     -- e.g. 'workday morning 9-11'
  gatekeeper_strategy TEXT,                   -- how to bypass front desk if needed
  dm_draft TEXT,                              -- AI-generated, copy-paste ready
  dm_draft_generated_at TIMESTAMPTZ,
  dm_draft_model TEXT,                        -- 'claude-sonnet-4-6'
  recommended_channel TEXT,                   -- snapshot of preferred_channel at draft time

  -- ─── State & provenance ──────────────────────────────────────────────
  -- "ZA PROVJERU" markers — any field where the agent is uncertain
  flagged_fields TEXT[] DEFAULT '{}',         -- e.g. ['ig_handle_personal', 'owner_name']
  data_quality TEXT DEFAULT 'unverified',     -- 'verified' | 'partial' | 'unverified' | 'flagged'
  source_urls TEXT[] DEFAULT '{}',           -- all URLs we scraped/cited

  -- Pipeline state — rotation logic uses these
  enrichment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (enrichment_status IN ('pending', 'enriching', 'enriched', 'failed', 'do_not_contact')),
  outreach_status TEXT NOT NULL DEFAULT 'none'
    CHECK (outreach_status IN ('none', 'drafted', 'sent', 'replied', 'booked', 'lost', 'do_not_contact')),
  enrichment_error TEXT,
  enriched_at TIMESTAMPTZ,
  last_surfaced_at TIMESTAMPTZ,               -- last time included in a daily batch
  surfaced_count INT DEFAULT 0,               -- how many batches have included this clinic
  ai_cost_eur NUMERIC DEFAULT 0,              -- accumulated enrichment + drafting cost

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One clinic per OIB (registered legal entity). NULL OIB allowed during
  -- discovery — uniqueness only enforced when present (partial index below).
  CONSTRAINT owner_radar_clinic_oib_check CHECK (oib IS NULL OR oib ~ '^[0-9]{11}$')
);

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_radar_clinics_oib_unique
  ON public.owner_radar_clinics (oib)
  WHERE oib IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_owner_radar_clinics_score
  ON public.owner_radar_clinics (composite_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_owner_radar_clinics_enrich
  ON public.owner_radar_clinics (enrichment_status, geo_priority);
CREATE INDEX IF NOT EXISTS idx_owner_radar_clinics_outreach
  ON public.owner_radar_clinics (outreach_status, last_surfaced_at NULLS FIRST);
CREATE INDEX IF NOT EXISTS idx_owner_radar_clinics_city
  ON public.owner_radar_clinics (city);

-- ─── 2. Daily batches ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.owner_radar_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_date DATE NOT NULL,
  -- Composition: 5 new + 5 rotated per Leonardo 2026-05-20 (Q2 hybrid).
  -- Stored as ordered array so UI can render the rank exactly as we saved it.
  clinic_ids UUID[] NOT NULL DEFAULT '{}',
  new_count INT DEFAULT 0,
  rotated_count INT DEFAULT 0,
  -- City focus snapshot (NULL = mixed, score-driven per Leonardo Q3)
  primary_city TEXT,
  -- Cost + delivery
  total_ai_cost_eur NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'enriching', 'delivered', 'reviewed', 'failed')),
  status_error TEXT,
  notion_page_id TEXT,                        -- Notion sync target
  notion_synced_at TIMESTAMPTZ,
  jarvis_pushed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT owner_radar_batches_unique_date UNIQUE (batch_date)
);

CREATE INDEX IF NOT EXISTS idx_owner_radar_batches_date
  ON public.owner_radar_batches (batch_date DESC);

-- ─── 3. Per-clinic outreach history + AI learning loop ───────────────
-- Separated from `outreach` table to keep IG-DM-owner-radar specific data
-- clean: we track Leonardo's diff against the AI draft, which is what
-- powers the "what edits is Leo making → train the next drafts" loop.
CREATE TABLE IF NOT EXISTS public.owner_radar_outreach (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.owner_radar_clinics(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.owner_radar_batches(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('ig_dm', 'linkedin', 'email', 'phone')),
  recipient_handle TEXT,                      -- the @handle / URL / phone we sent to
  -- Drafts: ai_dm is what we generated, leo_dm is what Leonardo actually sent
  -- (after his edits). Diff between them = training signal for next prompts.
  ai_dm TEXT NOT NULL,
  ai_dm_model TEXT,
  leo_dm TEXT,                                -- populated when Leonardo sends
  leo_edit_summary TEXT,                      -- one-liner: what he changed and why
  status TEXT NOT NULL DEFAULT 'drafted'
    CHECK (status IN ('drafted', 'sent', 'replied', 'booked', 'lost', 'do_not_contact')),
  sent_at TIMESTAMPTZ,
  replied_at TIMESTAMPTZ,
  reply_sentiment TEXT,                       -- 'positive' | 'negative' | 'neutral' | 'spam'
  reply_excerpt TEXT,                         -- first ~200 chars of reply
  booked_at TIMESTAMPTZ,
  meeting_at TIMESTAMPTZ,
  outcome_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_owner_radar_outreach_clinic
  ON public.owner_radar_outreach (clinic_id);
CREATE INDEX IF NOT EXISTS idx_owner_radar_outreach_batch
  ON public.owner_radar_outreach (batch_id);
CREATE INDEX IF NOT EXISTS idx_owner_radar_outreach_status
  ON public.owner_radar_outreach (status, sent_at DESC);

-- ─── RLS: single-tenant; everything is Leonardo's ────────────────────
ALTER TABLE public.owner_radar_clinics  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_radar_batches  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_radar_outreach ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth orc" ON public.owner_radar_clinics;
CREATE POLICY "auth orc" ON public.owner_radar_clinics
  FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "auth orb" ON public.owner_radar_batches;
CREATE POLICY "auth orb" ON public.owner_radar_batches
  FOR ALL USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "auth oro" ON public.owner_radar_outreach;
CREATE POLICY "auth oro" ON public.owner_radar_outreach
  FOR ALL USING (auth.role() = 'authenticated');

-- ─── updated_at trigger (match clinic_call_queue pattern) ────────────
CREATE OR REPLACE FUNCTION public.owner_radar_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_owner_radar_clinics_updated
  ON public.owner_radar_clinics;
CREATE TRIGGER trg_owner_radar_clinics_updated
  BEFORE UPDATE ON public.owner_radar_clinics
  FOR EACH ROW EXECUTE FUNCTION public.owner_radar_touch_updated_at();

DROP TRIGGER IF EXISTS trg_owner_radar_batches_updated
  ON public.owner_radar_batches;
CREATE TRIGGER trg_owner_radar_batches_updated
  BEFORE UPDATE ON public.owner_radar_batches
  FOR EACH ROW EXECUTE FUNCTION public.owner_radar_touch_updated_at();

DROP TRIGGER IF EXISTS trg_owner_radar_outreach_updated
  ON public.owner_radar_outreach;
CREATE TRIGGER trg_owner_radar_outreach_updated
  BEFORE UPDATE ON public.owner_radar_outreach
  FOR EACH ROW EXECUTE FUNCTION public.owner_radar_touch_updated_at();
