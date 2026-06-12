-- Phase 2: Synthesis Engine migrations
-- Run: psql $DATABASE_URL -f drizzle/0001_phase2_synthesis.sql

ALTER TABLE signals
  ADD COLUMN IF NOT EXISTS embedded_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duplicate_of UUID REFERENCES signals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS signals_embedded_at_idx ON signals (embedded_at)
  WHERE embedded_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS signals_duplicate_of_idx ON signals (duplicate_of)
  WHERE duplicate_of IS NOT NULL;

ALTER TABLE clusters
  ADD COLUMN IF NOT EXISTS description TEXT;
