#!/usr/bin/env bash
# Sync VPS checkout to origin/main without losing local secrets (.env files).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$HOME/LifeOS}"
BRANCH="${DEPLOY_BRANCH:-main}"

log() {
  echo "[sync] $*"
}

cd "$DEPLOY_DIR"

ENV_BACKUP=""
WEB_ENV_BACKUP=""
cleanup() {
  [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ] && rm -f "$ENV_BACKUP"
  [ -n "$WEB_ENV_BACKUP" ] && [ -f "$WEB_ENV_BACKUP" ] && rm -f "$WEB_ENV_BACKUP"
}
trap cleanup EXIT

if [ -f .env ]; then
  ENV_BACKUP=$(mktemp)
  cp .env "$ENV_BACKUP"
fi
if [ -f apps/web/.env.local ]; then
  WEB_ENV_BACKUP=$(mktemp)
  cp apps/web/.env.local "$WEB_ENV_BACKUP"
fi

log "Fetching origin/$BRANCH..."
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git reset --hard "origin/$BRANCH"

if [ -n "$ENV_BACKUP" ] && [ -s "$ENV_BACKUP" ]; then
  cp "$ENV_BACKUP" .env
  log "Restored .env"
fi
if [ -n "$WEB_ENV_BACKUP" ] && [ -s "$WEB_ENV_BACKUP" ]; then
  cp "$WEB_ENV_BACKUP" apps/web/.env.local
  log "Restored apps/web/.env.local"
fi

log "Synced to origin/$BRANCH ($(git rev-parse --short HEAD))"
