-- Owner Radar — "poslano → Javljeni vlasnici" (2026-05-24)
--
-- outreach_status already carries 'sent' (+ replied/booked/lost) from 0035.
-- This just adds an explicit timestamp so the "Javljeni vlasnici" view can
-- sort contacted owners by most-recently-contacted. Additive + nullable →
-- safe on existing rows, no backfill.

ALTER TABLE public.owner_radar_clinics
  ADD COLUMN IF NOT EXISTS outreach_sent_at TIMESTAMPTZ;

-- Fast lookup for the "Javljeni vlasnici" tab (anyone we've reached out to).
CREATE INDEX IF NOT EXISTS idx_owner_radar_clinics_contacted
  ON public.owner_radar_clinics (outreach_sent_at DESC NULLS LAST)
  WHERE outreach_status IN ('sent', 'replied', 'booked', 'lost');
