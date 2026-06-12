#!/usr/bin/env bash
# Shared bootstrap: sync repo on VPS and restore local env files.
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$HOME/LifeOS}"
BRANCH="${DEPLOY_BRANCH:-main}"

cd "$DEPLOY_DIR"

if [ -f scripts/vps-git-sync.sh ]; then
  bash scripts/vps-git-sync.sh
  exit 0
fi

ENV_B=/tmp/lifeos-env.bak
WEB_B=/tmp/lifeos-web-env.bak
[ -f .env ] && cp .env "$ENV_B"
[ -f apps/web/.env.local ] && cp apps/web/.env.local "$WEB_B"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git reset --hard "origin/$BRANCH"
[ -f "$ENV_B" ] && cp "$ENV_B" .env
[ -f "$WEB_B" ] && cp "$WEB_B" apps/web/.env.local
echo "[sync] Bootstrapped to origin/$BRANCH ($(git rev-parse --short HEAD))"
