-- Sprint 7: curated public homepage samples
ALTER TABLE signals
  ADD COLUMN IF NOT EXISTS is_public_sample BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS signals_public_sample_idx
  ON signals (is_public_sample)
  WHERE is_public_sample = true;
