#!/usr/bin/env bash
# Print the private edit link for a saved proposal.
#
#   sudo bash /opt/maddux/deploy/edit-link.sh <proposal-id>
#
# Proposals saved before edit links existed get their token the first time the
# app opens the database; this script also sets one if it's still missing.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/maddux}"
APP_USER="${APP_USER:-maddux}"
ENV_FILE="$APP_DIR/.env.production"

ID="${1:-}"
[[ "$ID" =~ ^[a-z0-9]{6,20}$ ]] || { echo "Usage: sudo bash $APP_DIR/deploy/edit-link.sh <proposal-id>   (the part after /p/ in the link)"; exit 1; }

sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && . '$ENV_FILE' && set +a && node scripts/edit-link.mjs '$ID'"
