-- Phase 4: Agent Loops — schema additions

-- Featured flag on signals and content_items
ALTER TABLE signals       ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;

-- Evaluation metrics (weekly aggregate)
CREATE TABLE IF NOT EXISTS evaluation_metrics (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_iso                  TEXT NOT NULL UNIQUE,
  avg_score_before_debate   NUMERIC(5,2),
  avg_score_after_debate    NUMERIC(5,2),
  pct_skipped_adversarial   NUMERIC(5,2),
  common_critique_patterns  JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prompt versions for reproducibility
CREATE TABLE IF NOT EXISTS prompt_versions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_name TEXT NOT NULL,
  body_text   TEXT NOT NULL,
  version_num INTEGER NOT NULL DEFAULT 1,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (prompt_name, version_num)
);

-- Add prompt_version_id to agent_runs (nullable — not all runs use versioned prompts)
ALTER TABLE agent_runs ADD COLUMN IF NOT EXISTS prompt_version_id UUID REFERENCES prompt_versions(id) ON DELETE SET NULL;
