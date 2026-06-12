#!/usr/bin/env bash
# Start LiteLLM proxy on port 4000 (required for signal scoring).
set -euo pipefail
cd "$(dirname "$0")/.."
COMPOSE="docker compose -f infrastructure/docker-compose.yml --env-file .env"
if ! grep -qE '^OPENAI_API_KEY=.+' .env 2>/dev/null; then
  echo "Add OPENAI_API_KEY to .env (LiteLLM uses it for scoring, embeddings, and generation)."
  exit 1
fi
$COMPOSE up -d litellm
echo "Waiting for LiteLLM..."
for i in {1..30}; do
  if curl -fsS http://127.0.0.1:4000/health/liveliness >/dev/null 2>&1; then
    echo "LiteLLM is up on http://127.0.0.1:4000"
    exit 0
  fi
  sleep 2
done
echo "LiteLLM did not become healthy — check: docker compose -f infrastructure/docker-compose.yml logs litellm"
exit 1
