-- Minimal column required by internal engine ingest (src/db/schema signals).
ALTER TABLE signals ADD COLUMN IF NOT EXISTS entity_assigned_at TIMESTAMPTZ;
