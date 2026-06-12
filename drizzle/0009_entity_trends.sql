-- Entity trends: memberships, aliases, weekly stats, rollups; extend entity_nodes + signals.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE entity_nodes ADD COLUMN IF NOT EXISTS normalized_key TEXT;

UPDATE entity_nodes
SET normalized_key = lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))
WHERE normalized_key IS NULL OR normalized_key = '';

-- Disambiguate any duplicate normalized_keys (keep first row per key by created_at)
WITH ranked AS (
  SELECT id,
         normalized_key,
         row_number() OVER (PARTITION BY normalized_key ORDER BY created_at ASC) AS rn
  FROM entity_nodes
),
suffix AS (
  SELECT id FROM ranked WHERE rn > 1
)
UPDATE entity_nodes e
SET normalized_key = e.normalized_key || '-' || replace(substring(e.id::text from 1 for 8), '-', '')
FROM suffix s WHERE e.id = s.id;

ALTER TABLE entity_nodes ALTER COLUMN normalized_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_nodes_normalized_key_unique ON entity_nodes (normalized_key);

CREATE TABLE IF NOT EXISTS entity_aliases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  alias_normalized TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (alias_normalized)
);

CREATE INDEX IF NOT EXISTS idx_entity_aliases_entity_id ON entity_aliases (entity_id);

CREATE TABLE IF NOT EXISTS signal_entity_memberships (
  signal_id UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  confidence REAL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (signal_id, entity_id, role)
);

CREATE INDEX IF NOT EXISTS idx_signal_entity_memberships_entity ON signal_entity_memberships (entity_id);
CREATE INDEX IF NOT EXISTS idx_signal_entity_memberships_signal ON signal_entity_memberships (signal_id);

CREATE TABLE IF NOT EXISTS entity_week_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  week_iso TEXT NOT NULL,
  signal_count INTEGER NOT NULL DEFAULT 0,
  avg_score NUMERIC(5, 2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entity_id, week_iso)
);

CREATE INDEX IF NOT EXISTS idx_entity_week_stats_entity ON entity_week_stats (entity_id);

CREATE TABLE IF NOT EXISTS entity_rollups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entity_nodes(id) ON DELETE CASCADE,
  week_iso TEXT NOT NULL,
  summary_md TEXT NOT NULL,
  model TEXT,
  signal_count_snapshotted INTEGER,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entity_id, week_iso)
);

CREATE INDEX IF NOT EXISTS idx_entity_rollups_entity ON entity_rollups (entity_id);

ALTER TABLE signals ADD COLUMN IF NOT EXISTS entity_assigned_at TIMESTAMPTZ;

INSERT INTO system_config (key, value) VALUES ('entity_assignment_enabled', 'true')
ON CONFLICT (key) DO NOTHING;
