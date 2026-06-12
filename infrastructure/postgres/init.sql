-- ============ EXTENSIONS ============
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ BETTER AUTH TABLES ============
-- These tables are managed by Better Auth via the Drizzle adapter.
-- Column names match Better Auth's default camelCase Drizzle schema.

CREATE TABLE IF NOT EXISTS "user" (
  "id"            TEXT PRIMARY KEY,
  "name"          TEXT NOT NULL,
  "email"         TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image"         TEXT,
  "createdAt"     TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt"     TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id"          TEXT PRIMARY KEY,
  "expiresAt"   TIMESTAMP NOT NULL,
  "token"       TEXT NOT NULL UNIQUE,
  "createdAt"   TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt"   TIMESTAMP NOT NULL DEFAULT NOW(),
  "ipAddress"   TEXT,
  "userAgent"   TEXT,
  "userId"      TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id"                      TEXT PRIMARY KEY,
  "accountId"               TEXT NOT NULL,
  "providerId"              TEXT NOT NULL,
  "userId"                  TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken"             TEXT,
  "refreshToken"            TEXT,
  "idToken"                 TEXT,
  "accessTokenExpiresAt"    TIMESTAMP,
  "refreshTokenExpiresAt"   TIMESTAMP,
  "scope"                   TEXT,
  "password"                TEXT,
  "createdAt"               TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt"               TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id"          TEXT PRIMARY KEY,
  "identifier"  TEXT NOT NULL,
  "value"       TEXT NOT NULL,
  "expiresAt"   TIMESTAMP NOT NULL,
  "createdAt"   TIMESTAMP DEFAULT NOW(),
  "updatedAt"   TIMESTAMP DEFAULT NOW()
);

-- ============ ENUMS ============
CREATE TYPE app_role AS ENUM ('admin', 'operator', 'viewer');
CREATE TYPE source_kind AS ENUM ('arxiv', 'github', 'rss', 'hackernews', 'openalex');
CREATE TYPE signal_category AS ENUM ('Infrastructure', 'Agents', 'OSS', 'Enterprise', 'LLMs', 'Uncategorized');
CREATE TYPE cluster_momentum AS ENUM ('rising', 'stable', 'fading');
CREATE TYPE analysis_dimension AS ENUM (
  'infrastructure','enterprise','coordination','automation','economic',
  'opportunity','strategic','risk','long_term','ecosystem'
);
CREATE TYPE content_type AS ENUM ('newsletter', 'linkedin_post', 'linkedin_article', 'research_article', 'x_post');
CREATE TYPE content_status AS ENUM ('pending', 'generating', 'ready', 'published', 'failed');
CREATE TYPE run_status AS ENUM ('pending', 'running', 'success', 'failed');

-- ============ USER ROLES ============
-- user_id is TEXT to match Better Auth's "user" table id type
CREATE TABLE user_roles (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  role       app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

-- ============ SOURCES ============
CREATE TABLE sources (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        source_kind NOT NULL,
  name        TEXT NOT NULL,
  url         TEXT NOT NULL,
  config      JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============ SIGNALS ============
CREATE TABLE signals (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id    UUID REFERENCES sources(id) ON DELETE SET NULL,
  external_id  TEXT,
  title        TEXT NOT NULL,
  url          TEXT,
  summary_raw  TEXT,
  category     signal_category NOT NULL DEFAULT 'Uncategorized',
  published_at TIMESTAMPTZ,
  ingested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  embedded_at  TIMESTAMPTZ,
  content_hash TEXT NOT NULL,
  embedding    vector(1536),
  duplicate_of UUID REFERENCES signals(id) ON DELETE SET NULL,
  raw          JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (content_hash)
);
CREATE INDEX signals_embedded_at_idx ON signals (embedded_at) WHERE embedded_at IS NOT NULL;
CREATE INDEX signals_duplicate_of_idx ON signals (duplicate_of) WHERE duplicate_of IS NOT NULL;
CREATE INDEX signals_published_at_idx ON signals (published_at DESC);
CREATE INDEX signals_category_idx ON signals (category);

-- ============ SIGNAL SCORES ============
CREATE TABLE signal_scores (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id  UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  scorer     TEXT NOT NULL,
  score      INT NOT NULL CHECK (score BETWEEN 0 AND 100),
  rationale  TEXT,
  scored_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (signal_id, scorer)
);
CREATE INDEX signal_scores_signal_idx ON signal_scores (signal_id);

-- ============ CLUSTERS ============
CREATE TABLE clusters (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label        TEXT NOT NULL,
  week_iso     TEXT NOT NULL,
  momentum     cluster_momentum NOT NULL DEFAULT 'stable',
  velocity_pct INT NOT NULL DEFAULT 0,
  signal_count INT NOT NULL DEFAULT 0,
  prev_count   INT NOT NULL DEFAULT 0,
  centroid     JSONB,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (label, week_iso)
);

CREATE TABLE cluster_signals (
  cluster_id UUID NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  signal_id  UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  distance   REAL,
  PRIMARY KEY (cluster_id, signal_id)
);

-- ============ ANALYSES ============
CREATE TABLE analyses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id  UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  dimension  analysis_dimension NOT NULL,
  body       TEXT NOT NULL,
  model      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (signal_id, dimension)
);

-- ============ CONTENT ============
CREATE TABLE content_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type         content_type NOT NULL,
  title        TEXT NOT NULL,
  status       content_status NOT NULL DEFAULT 'pending',
  body_md      TEXT,
  body_html    TEXT,
  meta         JSONB NOT NULL DEFAULT '{}'::jsonb,
  week_iso     TEXT,
  -- TEXT to match Better Auth user id
  created_by   TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);
CREATE INDEX content_items_status_idx ON content_items (status, updated_at DESC);

CREATE TABLE content_sources (
  content_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
  signal_id  UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  weight     REAL NOT NULL DEFAULT 1.0,
  PRIMARY KEY (content_id, signal_id)
);

-- ============ AGENT RUNS ============
CREATE TABLE agent_runs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow      TEXT NOT NULL,
  step          TEXT NOT NULL,
  status        run_status NOT NULL DEFAULT 'pending',
  parent_run_id UUID REFERENCES agent_runs(id) ON DELETE SET NULL,
  input         JSONB,
  output        JSONB,
  model         TEXT,
  latency_ms    INT,
  cost_usd      NUMERIC(10,6),
  error         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX agent_runs_workflow_idx ON agent_runs (workflow, created_at DESC);

-- ============ INGEST RUNS ============
CREATE TABLE ingest_runs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id    UUID REFERENCES sources(id) ON DELETE SET NULL,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at     TIMESTAMPTZ,
  items_seen   INT NOT NULL DEFAULT 0,
  items_new    INT NOT NULL DEFAULT 0,
  items_failed INT NOT NULL DEFAULT 0,
  error        TEXT
);
CREATE INDEX ingest_runs_started_idx ON ingest_runs (started_at DESC);

-- ============ UPDATED_AT TRIGGER ============
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;
CREATE TRIGGER content_items_touch
  BEFORE UPDATE ON content_items
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ============ SEED SOURCES ============
INSERT INTO sources (kind, name, url, config) VALUES
  ('arxiv',      'arXiv cs.AI',        'http://export.arxiv.org/api/query',          '{"query":"cat:cs.AI OR cat:cs.LG OR cat:cs.CL","max_results":50}'::jsonb),
  ('github',     'GitHub Trending AI', 'https://api.github.com/search/repositories', '{"q":"topic:llm OR topic:agents OR topic:ai-infrastructure","sort":"stars"}'::jsonb),
  ('hackernews', 'HN Top Stories',     'https://hacker-news.firebaseio.com/v0',       '{"limit":30}'::jsonb),
  ('openalex',   'OpenAlex AI Papers', 'https://api.openalex.org/works',             '{"concept":"C154945302"}'::jsonb),
  ('rss', 'Google Research',   'https://blog.research.google/feeds/posts/default?alt=rss', '{}'::jsonb),
  ('rss', 'OpenAI Blog',       'https://openai.com/news/rss.xml',                 '{}'::jsonb),
  ('rss', 'HuggingFace Blog',  'https://huggingface.co/blog/feed.xml',            '{}'::jsonb),
  ('rss', 'DeepMind Blog',     'https://deepmind.google/blog/rss.xml',            '{}'::jsonb),
  ('rss', 'BAIR Blog',         'https://bair.berkeley.edu/blog/feed.xml',         '{}'::jsonb);

-- ============ WEEKLY SIGNAL SELECTIONS (Phase A) ============
CREATE TABLE IF NOT EXISTS weekly_signal_selections (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_iso       TEXT NOT NULL,
  signal_id      UUID NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  global_rank    INTEGER NOT NULL,
  category_rank  INTEGER NOT NULL DEFAULT 0,
  selected_for   TEXT[] NOT NULL DEFAULT '{}',
  diversity_group TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (week_iso, signal_id)
);
CREATE INDEX IF NOT EXISTS wss_week_idx ON weekly_signal_selections (week_iso);

-- ============ SYSTEM CONFIG ============
CREATE TABLE IF NOT EXISTS system_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_config (key, value) VALUES ('operator_persona', 'founder')    ON CONFLICT (key) DO NOTHING;
INSERT INTO system_config (key, value) VALUES ('autonomous_mode',  'false')      ON CONFLICT (key) DO NOTHING;
INSERT INTO system_config (key, value) VALUES ('cost_alert_usd_daily', '10.00') ON CONFLICT (key) DO NOTHING;
