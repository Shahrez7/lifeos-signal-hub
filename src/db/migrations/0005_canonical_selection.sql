-- Weekly canonical signal selection table
-- One authoritative set per week that every downstream artifact reads from.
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

-- Seed default persona config
INSERT INTO system_config (key, value)
VALUES ('operator_persona', 'founder')
ON CONFLICT (key) DO NOTHING;

INSERT INTO system_config (key, value)
VALUES ('autonomous_mode', 'false')
ON CONFLICT (key) DO NOTHING;

INSERT INTO system_config (key, value)
VALUES ('cost_alert_usd_daily', '10.00')
ON CONFLICT (key) DO NOTHING;
