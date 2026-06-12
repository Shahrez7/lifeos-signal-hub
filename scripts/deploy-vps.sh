#!/usr/bin/env bash
# Deploy LifeOS on the VPS after git pull (used by GitHub Actions and manual runs).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$HOME/LifeOS}"
BRANCH="${DEPLOY_BRANCH:-main}"
WEB_PORT="${WEB_PORT:-3001}"

log() {
  echo "[deploy] $*"
}

cd "$DEPLOY_DIR"

log "Installing dependencies..."
npm ci

log "Running database migrations..."
npm run db:migrate:product
npm run db:migrate:entitlements
npm run db:migrate:lemonsqueezy
npm run db:migrate:public-sample
npm run db:migrate:engine-schema

log "Building product app..."
npm run build -w @lifeos/web

log "Restarting PM2 processes..."
if pm2 describe lifeos-web >/dev/null 2>&1; then
  pm2 restart lifeos-web
else
  log "lifeos-web not in PM2 — starting..."
  pm2 start npm --name lifeos-web --cwd "$DEPLOY_DIR" -- run start -w @lifeos/web
fi

if pm2 describe lifeos-engine >/dev/null 2>&1; then
  pm2 restart lifeos-engine --update-env
else
  log "lifeos-engine not in PM2 — starting dev server on 3002..."
  pm2 start npm --name lifeos-engine --cwd "$DEPLOY_DIR" -- run dev -- --port 3002 --host 127.0.0.1
fi

pm2 save

log "Waiting for internal engine on 3002..."
ENGINE_OK=0
for i in {1..30}; do
  if curl -fsS "http://127.0.0.1:3002/" >/dev/null 2>&1; then
    ENGINE_OK=1
    break
  fi
  sleep 2
done
if [ "$ENGINE_OK" -ne 1 ]; then
  log "ERROR: lifeos-engine did not respond on port 3002"
  pm2 logs lifeos-engine --lines 60 --nostream || true
  exit 1
fi
log "Internal engine is up on 3002."

log "Waiting for web app..."
for i in {1..30}; do
  if curl -fsS "http://127.0.0.1:${WEB_PORT}/" >/dev/null 2>&1; then
    log "Deploy complete — https://lifeoscore.ai is up."
    exit 0
  fi
  sleep 2
done

log "ERROR: web app did not respond on port ${WEB_PORT}"
pm2 logs lifeos-web --lines 40 --nostream || true
exit 1
