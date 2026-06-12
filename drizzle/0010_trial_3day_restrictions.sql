-- Trial: 3-day account preview with starter-like limits (paid features locked).

UPDATE plan_entitlements SET
  max_watchlists         = 1,
  signals_per_day        = 30,
  delayed_hours          = 24,
  has_operator_actions   = false,
  has_opportunity_scores = false,
  has_team_features      = false,
  has_api_access         = false,
  has_exports            = false
WHERE plan = 'trial';
