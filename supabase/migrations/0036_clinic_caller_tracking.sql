-- Clinic Caller tracking enrichment — 2026-05-23
--
-- Context: cold-call script rewritten (src/lib/vapi.ts) to the Haroon-style
-- 60–90s curiosity model whose GOAL is to send a FREE Riva demo (WhatsApp/mail)
-- and, if interested, book a 15-min call. The old schema (0025/0028) only
-- captured a coarse `outcome`; it had no place to record the things this new
-- flow actually produces: was a demo sent + where, did we reach the decision
-- maker, WHY they said no (learning loop), and how the call felt.
--
-- All columns are ADDITIVE + nullable → safe on existing rows, no backfill.
-- Mirrors the manual/human-caller logging path too (0028 pivot) so a human
-- caller filling the UI form populates the same fields the AI webhook would.

-- ── Per-attempt enrichment ────────────────────────────────────────────────
ALTER TABLE public.clinic_call_attempts
  -- Did we actually get past the gatekeeper to the owner/decision maker?
  ADD COLUMN IF NOT EXISTS decision_maker_reached BOOLEAN;

ALTER TABLE public.clinic_call_attempts
  -- Free Riva demo offered + accepted on this call → we owe a send.
  ADD COLUMN IF NOT EXISTS demo_offered BOOLEAN DEFAULT false;
ALTER TABLE public.clinic_call_attempts
  ADD COLUMN IF NOT EXISTS demo_sent BOOLEAN DEFAULT false;
ALTER TABLE public.clinic_call_attempts
  ADD COLUMN IF NOT EXISTS demo_channel TEXT
    CHECK (demo_channel IN ('whatsapp', 'email', 'sms', null));
ALTER TABLE public.clinic_call_attempts
  ADD COLUMN IF NOT EXISTS demo_sent_at TIMESTAMPTZ;

ALTER TABLE public.clinic_call_attempts
  -- Structured rejection reason for the learning loop. Free-text `notes` stays
  -- for nuance; this is the bucketed signal we aggregate to improve the script.
  ADD COLUMN IF NOT EXISTS objection_reason TEXT
    CHECK (objection_reason IN (
      'price',            -- "preskupo" / pita cijenu i odustane
      'has_solution',     -- "već imamo recepciju/sustav"
      'no_need',          -- "ne gubimo pozive" / "puni smo"
      'no_time',          -- "nemam vremena sad" (soft, retry-able)
      'not_decision_maker',-- gatekeeper, krivi kontakt
      'trust',            -- "ne znam tko ste" / skepsa
      'gdpr',             -- briga oko podataka pacijenata
      'bad_timing',       -- sezona/renovacija/godišnji
      'other',
      null
    ));

ALTER TABLE public.clinic_call_attempts
  -- Coarse read on how the prospect reacted — feeds prioritisation + script QA.
  ADD COLUMN IF NOT EXISTS sentiment TEXT
    CHECK (sentiment IN ('positive', 'neutral', 'negative', null));

ALTER TABLE public.clinic_call_attempts
  -- If they asked us to call back at a specific time.
  ADD COLUMN IF NOT EXISTS callback_requested_at TIMESTAMPTZ;

-- ── Queue-level rollup (final state of the clinic, not per-attempt) ────────
ALTER TABLE public.clinic_call_queue
  ADD COLUMN IF NOT EXISTS demo_sent_at TIMESTAMPTZ;
ALTER TABLE public.clinic_call_queue
  ADD COLUMN IF NOT EXISTS demo_channel TEXT
    CHECK (demo_channel IN ('whatsapp', 'email', 'sms', null));
ALTER TABLE public.clinic_call_queue
  ADD COLUMN IF NOT EXISTS final_objection_reason TEXT;
ALTER TABLE public.clinic_call_queue
  ADD COLUMN IF NOT EXISTS decision_maker_reached BOOLEAN;

-- Funnel queries: how many demos sent, conversion by objection, etc.
CREATE INDEX IF NOT EXISTS idx_cca_demo_sent
  ON public.clinic_call_attempts(demo_sent) WHERE demo_sent = true;
CREATE INDEX IF NOT EXISTS idx_cca_objection
  ON public.clinic_call_attempts(objection_reason) WHERE objection_reason IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ccq_demo_sent
  ON public.clinic_call_queue(demo_sent_at) WHERE demo_sent_at IS NOT NULL;
