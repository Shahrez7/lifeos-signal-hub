-- Phase 3: Content Engine

-- Fix embedding dimension (text-embedding-3-small = 1536 dims)
-- Note: existing embedding column must be dropped and recreated if data exists
-- For fresh installs this is handled by init.sql

-- Create listmonk database (Listmonk needs its own DB)
-- Run as superuser or with CREATE DATABASE privilege:
-- CREATE DATABASE listmonk;
-- GRANT ALL PRIVILEGES ON DATABASE listmonk TO lifeos;

-- content_versions table for regeneration history
CREATE TABLE IF NOT EXISTS content_versions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id  UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  body_md     TEXT,
  body_html   TEXT,
  version_num INTEGER NOT NULL DEFAULT 1,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS content_versions_content_idx ON content_versions (content_id, version_num DESC);
