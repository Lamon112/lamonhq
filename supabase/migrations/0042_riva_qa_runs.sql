-- 0042_riva_qa_runs.sql
--
-- Riva QA — voice-agent health audit runs.
--
-- One row per audit of one Riva ConvAI agent. The Riva QA cron (and the
-- manual "Run audit" button) audit each agent's live config + audio and
-- write a row here. The Riva QA room reads the latest row per agent;
-- regressions (status flips clean -> fail) page Leonardo via Jarvis.
--
-- Built 2026-06-13 after the standalone auditor caught word-eating
-- (phoneme dict deletes words on multilingual_v2), missing end_call tool,
-- and disable_first_message_interruptions=false across live agents.
--
-- Single-tenant RLS (auth.role() = 'authenticated') to match other tables.

CREATE TABLE IF NOT EXISTS public.riva_qa_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Which agent (stable slug from src/lib/rivaQa.ts) + display name snapshot
  agent_key TEXT NOT NULL,            -- 'dentorium' | 'mostarac' | 'batinic' | 'bdent'
  agent_name TEXT NOT NULL,
  agent_id TEXT,                       -- ElevenLabs agent_... id at run time

  -- Verdict
  status TEXT NOT NULL DEFAULT 'clean'
    CHECK (status IN ('clean', 'warn', 'fail', 'error')),
  eaten_words TEXT[] DEFAULT '{}',    -- words the dict deletes (audio differential)
  issues TEXT[] DEFAULT '{}',         -- human-readable headline issues
  error_text TEXT,

  -- Config snapshot (for the panel + history)
  model TEXT,
  voice_id TEXT,
  phoneme_count INT,
  has_end_call BOOLEAN,
  disable_first_msg_interruptions BOOLEAN,
  asr_keywords INT,

  -- Full structured result (RivaAuditResult) for drill-down
  result JSONB,

  -- Provenance
  triggered_by TEXT NOT NULL DEFAULT 'cron'    -- 'cron' | 'manual'
    CHECK (triggered_by IN ('cron', 'manual')),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_riva_qa_runs_agent_created
  ON public.riva_qa_runs (agent_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_riva_qa_runs_status
  ON public.riva_qa_runs (status, created_at DESC);

ALTER TABLE public.riva_qa_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth riva_qa_runs" ON public.riva_qa_runs;
CREATE POLICY "auth riva_qa_runs" ON public.riva_qa_runs
  FOR ALL USING (auth.role() = 'authenticated');
