-- Sprint 3: signal view tracking + API request log

CREATE TABLE IF NOT EXISTS signal_views (
  user_id    text NOT NULL,
  signal_id  uuid NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  view_date  date NOT NULL DEFAULT CURRENT_DATE,
  viewed_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, signal_id, view_date)
);

CREATE INDEX IF NOT EXISTS signal_views_user_date_idx
  ON signal_views (user_id, view_date DESC);

CREATE TABLE IF NOT EXISTS api_request_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      text NOT NULL,
  endpoint     text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_request_log_user_time_idx
  ON api_request_log (user_id, requested_at DESC);
