-- Sprint 1: Lemon Squeezy billing columns on user_profiles
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS lemon_customer_id text,
  ADD COLUMN IF NOT EXISTS lemon_subscription_id text,
  ADD COLUMN IF NOT EXISTS lemon_subscription_status text,
  ADD COLUMN IF NOT EXISTS lemon_portal_url text;

CREATE INDEX IF NOT EXISTS idx_user_profiles_lemon_subscription
  ON user_profiles (lemon_subscription_id)
  WHERE lemon_subscription_id IS NOT NULL;
