-- Phase B product tables

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id               text PRIMARY KEY,
  persona               text NOT NULL DEFAULT 'founder',
  plan                  text NOT NULL DEFAULT 'trial',
  trial_ends_at         timestamptz,
  onboarding_completed  boolean NOT NULL DEFAULT false,
  api_key               text UNIQUE,
  newsletter_frequency  text NOT NULL DEFAULT 'weekly',
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_interests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    text NOT NULL,
  kind       text NOT NULL,
  value      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, kind, value)
);

CREATE TABLE IF NOT EXISTS watchlists (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     text NOT NULL,
  name        text NOT NULL,
  is_shared   boolean NOT NULL DEFAULT false,
  share_token text UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS watchlist_items (
  watchlist_id uuid NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
  signal_id    uuid NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  added_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (watchlist_id, signal_id)
);

CREATE TABLE IF NOT EXISTS saved_signals (
  user_id   text NOT NULL,
  signal_id uuid NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  saved_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, signal_id)
);

CREATE TABLE IF NOT EXISTS plan_entitlements (
  plan                   text PRIMARY KEY,
  max_watchlists         integer,
  signals_per_day        integer,
  delayed_hours          integer NOT NULL DEFAULT 0,
  has_operator_actions   boolean NOT NULL DEFAULT false,
  has_opportunity_scores boolean NOT NULL DEFAULT false,
  has_team_features      boolean NOT NULL DEFAULT false,
  has_api_access         boolean NOT NULL DEFAULT false,
  has_exports            boolean NOT NULL DEFAULT false
);

INSERT INTO plan_entitlements VALUES
  ('trial',      1,    30,    24, false, false, false, false, false),
  ('starter',    1,    50,    24, false, false, false, false, false),
  ('pro',        null, null,  0,  true,  true,  false, true,  true),
  ('team',       null, null,  0,  true,  true,  true,  true,  true),
  ('enterprise', null, null,  0,  true,  true,  true,  true,  true)
ON CONFLICT (plan) DO NOTHING;

CREATE TABLE IF NOT EXISTS referrals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id text NOT NULL,
  referred_id text NOT NULL UNIQUE,
  credited_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
