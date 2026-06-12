#!/usr/bin/env bash
# Run a LifeOS maintenance script on the VPS (called by GitHub Actions).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$HOME/LifeOS}"
SCRIPT="$1"

if [ -z "$SCRIPT" ]; then
  echo "Usage: bash scripts/vps-run.sh <script-name.mjs|deploy-vps.sh>"
  exit 1
fi

cd "$DEPLOY_DIR"
bash scripts/vps-bootstrap.sh

case "$SCRIPT" in
  deploy-vps.sh)
    bash scripts/deploy-vps.sh
    ;;
  *.mjs)
    node "scripts/$SCRIPT"
    ;;
  *)
    echo "Unknown script: $SCRIPT"
    exit 1
    ;;
esac
