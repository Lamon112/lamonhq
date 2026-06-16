-- 0043_morning_briefs.sql
--
-- Morning Brief — agentic "department meeting" output (top-5 daily priorities).
-- One row per run (cron each morning + manual "Run meeting now"). The Command
-- Center room reads the latest row. Built 2026-06-15.
-- Single-tenant RLS (auth.role() = 'authenticated') like other tables.

CREATE TABLE IF NOT EXISTS public.morning_briefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  triggered_by TEXT NOT NULL DEFAULT 'cron' CHECK (triggered_by IN ('cron', 'manual')),
  focus TEXT,                       -- one-line focus of the day
  priorities JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [{rank,title,why,domain,action}]
  departments JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{key,role,emoji,summary,items[]}]
  model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_morning_briefs_created ON public.morning_briefs (created_at DESC);

ALTER TABLE public.morning_briefs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "auth morning_briefs" ON public.morning_briefs;
CREATE POLICY "auth morning_briefs" ON public.morning_briefs
  FOR ALL USING (auth.role() = 'authenticated');
