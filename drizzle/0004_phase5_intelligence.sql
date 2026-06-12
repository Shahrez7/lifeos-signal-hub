-- Phase 5: Advanced Intelligence — schema additions

-- Cluster history (weekly snapshots for trend prediction)
CREATE TABLE IF NOT EXISTS cluster_history (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cluster_id   UUID NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  week_iso     TEXT NOT NULL,
  signal_count INTEGER NOT NULL DEFAULT 0,
  avg_score    NUMERIC(5,2),
  top_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cluster_id, week_iso)
);

-- Cluster predictions (2-week-ahead growth forecasts)
CREATE TABLE IF NOT EXISTS cluster_predictions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cluster_id       UUID NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  week_iso         TEXT NOT NULL,
  projected_growth NUMERIC(6,2),
  confidence       NUMERIC(4,3),
  narrative_text   TEXT,
  model            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cluster_id, week_iso)
);

-- Contradictions (conflicting claims across signals)
CREATE TABLE IF NOT EXISTS contradictions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id           UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  contradicts_signal_id UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  claim_text          TEXT NOT NULL,
  probability         NUMERIC(4,3) NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (signal_id, contradicts_signal_id)
);

-- Narratives (semantic theme shifts over time)
CREATE TABLE IF NOT EXISTS narratives (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  theme            TEXT NOT NULL,
  start_week       TEXT NOT NULL,
  end_week         TEXT,
  shift_description TEXT,
  signal_count     INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Opportunities (startup opportunity briefs)
CREATE TABLE IF NOT EXISTS opportunities (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title                TEXT NOT NULL,
  technology           TEXT,
  market_size_estimate TEXT,
  key_risks            JSONB NOT NULL DEFAULT '[]'::jsonb,
  comparable_companies JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_signal_ids    JSONB NOT NULL DEFAULT '[]'::jsonb,
  week_iso             TEXT,
  score                INTEGER,
  status               TEXT NOT NULL DEFAULT 'draft',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- System config (key-value for runtime flags like autonomous_mode)
CREATE TABLE IF NOT EXISTS system_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed defaults
INSERT INTO system_config (key, value) VALUES
  ('autonomous_mode', 'false'),
  ('debate_enabled',  'false'),
  ('ingest_enabled',  'true')
ON CONFLICT (key) DO NOTHING;

-- Entity graph shadow tables (AGE fallback — recursive CTE traversal)
CREATE TABLE IF NOT EXISTS entity_nodes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL UNIQUE,
  kind       TEXT NOT NULL,  -- Organization, Model, Framework, Benchmark, Paper
  meta       JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS entity_edges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id     UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  to_id       UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  relation    TEXT NOT NULL,  -- influences, competes_with, builds_on, funded_by, released
  weight      REAL NOT NULL DEFAULT 1.0,
  source_signal_id UUID REFERENCES signals(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (from_id, to_id, relation)
);

CREATE INDEX IF NOT EXISTS idx_entity_edges_from ON entity_edges(from_id);
CREATE INDEX IF NOT EXISTS idx_entity_edges_to   ON entity_edges(to_id);
CREATE INDEX IF NOT EXISTS idx_cluster_history_cluster ON cluster_history(cluster_id);
CREATE INDEX IF NOT EXISTS idx_contradictions_signal ON contradictions(signal_id);
