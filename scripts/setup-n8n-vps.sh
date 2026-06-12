#!/usr/bin/env bash
# LifeOS VPS: install n8n + import hourly ingestion workflow (no placeholders).
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f infrastructure/docker-compose.yml --env-file .env"
ENV_FILE=".env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE — create it from .env.example first."
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

if [[ -z "${INTERNAL_API_KEY:-}" ]]; then
  echo "INTERNAL_API_KEY is empty in .env — engine ingest will fail."
  exit 1
fi

append_env() {
  local key="$1"
  local val="$2"
  if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    return 0
  fi
  printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
  echo "Added ${key} to .env"
}

# Generate n8n secrets only if missing
if ! grep -q '^N8N_BASIC_AUTH_USER=' "$ENV_FILE" 2>/dev/null; then
  append_env "N8N_BASIC_AUTH_USER" "admin"
fi
if ! grep -q '^N8N_BASIC_AUTH_PASSWORD=' "$ENV_FILE" 2>/dev/null; then
  append_env "N8N_BASIC_AUTH_PASSWORD" "$(openssl rand -hex 24)"
fi
if ! grep -q '^N8N_ENCRYPTION_KEY=' "$ENV_FILE" 2>/dev/null; then
  append_env "N8N_ENCRYPTION_KEY" "$(openssl rand -hex 16)"
fi

set -a
source "$ENV_FILE"
set +a

echo "=== Preflight: engine, synthesis, litellm ==="
for url in "http://127.0.0.1:3002/" "http://127.0.0.1:8001/health" "http://127.0.0.1:4000/health/liveliness"; do
  if ! curl -fsS "$url" >/dev/null 2>&1; then
    echo "Not reachable: $url"
    echo "Start lifeos-engine (pm2), lifeos-synthesis (docker), litellm (docker) first."
    exit 1
  fi
  echo "OK $url"
done

echo "=== Starting n8n (host network, port 5678) ==="
$COMPOSE up -d n8n

echo "Waiting for n8n UI..."
for i in $(seq 1 60); do
  if curl -fsS -u "${N8N_BASIC_AUTH_USER}:${N8N_BASIC_AUTH_PASSWORD}" \
    "http://127.0.0.1:5678/healthz" >/dev/null 2>&1; then
    echo "n8n is up."
    break
  fi
  sleep 2
  if [[ "$i" -eq 60 ]]; then
    echo "n8n did not become healthy. Logs:"
    $COMPOSE logs --tail 40 n8n
    exit 1
  fi
done

CONTAINER="$($COMPOSE ps -q n8n | head -1)"
if [[ -z "$CONTAINER" ]]; then
  echo "n8n container not found."
  exit 1
fi

WF="/tmp/lifeos-ingestion-schedule.json"
cp infrastructure/n8n/workflows/ingestion-schedule.json "$WF"
docker cp "$WF" "${CONTAINER}:/tmp/ingestion-schedule.json"

WORKFLOW_ID="7f3e9a2b-1c4d-5e6f-8a9b-0c1d2e3f4a5b"

echo "=== Import + activate workflow ==="
docker exec -u node "$CONTAINER" n8n import:workflow \
  --input=/tmp/ingestion-schedule.json

if docker exec -u node "$CONTAINER" n8n publish:workflow \
  --id="$WORKFLOW_ID" 2>/dev/null; then
  echo "Workflow published — restarting n8n so the schedule trigger registers..."
  $COMPOSE restart n8n
  sleep 8
  echo "Workflow published (active)."
else
  echo "CLI publish skipped — toggle Active in n8n UI after owner setup."
fi

echo "=== Verify workflow in database ==="
docker exec -u node "$CONTAINER" n8n export:workflow --id="$WORKFLOW_ID" --output=/tmp/verify-workflow.json 2>/dev/null || true
docker exec "$CONTAINER" sh -c 'test -s /tmp/verify-workflow.json && head -c 120 /tmp/verify-workflow.json && echo "" || echo "export failed — finish owner setup at /setup then import via UI"'

echo "=== Manual test (same as n8n hourly run) ==="
INGEST_OUT="$(curl -fsS -X POST "http://127.0.0.1:3002/api/internal/ingest" \
  -H "x-internal-key: ${INTERNAL_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{}')"
echo "ingest: $INGEST_OUT"

EMBED_OUT="$(curl -fsS -X POST "http://127.0.0.1:8001/embed" \
  -H "Content-Type: application/json" \
  -d '{}')"
echo "embed: $EMBED_OUT"

echo ""
echo "=============================================="
echo "n8n is ready."
echo "  URL:      http://127.0.0.1:5678"
echo "  User:     ${N8N_BASIC_AUTH_USER}"
echo "  Password: ${N8N_BASIC_AUTH_PASSWORD}"
echo "  Workflow: LifeOS — Scheduled Ingestion (active, every hour)"
echo ""
echo "Disable GitHub hourly ingest:"
echo "  GitHub → Actions → Hourly ingest (VPS) → ⋯ → Disable workflow"
echo "=============================================="
