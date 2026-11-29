#!/usr/bin/env bash
# Maddux one-shot server setup for Ubuntu 24.04 (run as root).
#
#   curl -fsSL https://raw.githubusercontent.com/mrbags/maddux/main/deploy/setup.sh -o setup.sh
#   sudo bash setup.sh
#
# Safe to run again: it updates the code, rebuilds and restarts.
# Settings can be overridden with environment variables, for example:
#   DOMAIN=maddux.phineas.cloud PORT=3077 sudo -E bash setup.sh

set -euo pipefail

# Everything runs from main(), so bash has read the whole script before the git update
# below replaces this file.
main() {
DOMAIN="${DOMAIN:-maddux.phineas.cloud}"
REPO_URL="${REPO_URL:-https://github.com/mrbags/maddux.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/maddux}"
DATA_DIR="${DATA_DIR:-/var/lib/maddux}"
APP_USER="${APP_USER:-maddux}"
PORT="${PORT:-3077}"
ENV_FILE="$APP_DIR/.env.production"

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!!  %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mxx  %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (sudo bash setup.sh)."
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || warn "This script is written for Ubuntu 24.04; you're on ${PRETTY_NAME:-unknown}."

say "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git nginx certbot python3-certbot-nginx build-essential python3 dnsutils

say "Installing Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v
command -v pm2 >/dev/null || npm install -g pm2

say "Creating the $APP_USER user and folders"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash "$APP_USER"
mkdir -p "$DATA_DIR"
chown -R "$APP_USER:$APP_USER" "$DATA_DIR"
chmod 750 "$DATA_DIR"

say "Fetching the code into $APP_DIR"
if [ -d "$APP_DIR/.git" ]; then
  sudo -u "$APP_USER" git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  sudo -u "$APP_USER" git -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  mkdir -p "$APP_DIR"
  chown "$APP_USER:$APP_USER" "$APP_DIR"
  sudo -u "$APP_USER" git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

say "Setting up $ENV_FILE"
if [ ! -f "$ENV_FILE" ]; then
  KEY=""
  if [ -t 0 ]; then
    echo "Paste your Anthropic API key (input is hidden), or press Enter to add it later:"
    read -rs KEY || true
    echo
  fi
  SALT="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"
  cat > "$ENV_FILE" <<EOF
ANTHROPIC_API_KEY=$KEY
MADDUX_MODEL=claude-sonnet-5-5
MADDUX_EFFORT=low
MADDUX_RATE_PER_HOUR=5
MADDUX_EDIT_RATE_PER_HOUR=20
MADDUX_DAILY_CAP=200
MADDUX_DB_PATH=$DATA_DIR/maddux.db
MADDUX_SALT=$SALT
NEXT_PUBLIC_SITE_URL=https://$DOMAIN
MADDUX_MOCK=0
PORT=$PORT
RESEND_API_KEY=
MADDUX_EMAIL_FROM=
EOF
  unset KEY
  [ -n "$(grep '^ANTHROPIC_API_KEY=.' "$ENV_FILE" || true)" ] || warn "No API key yet. Add it later with: sudo nano $ENV_FILE  (then: sudo -u $APP_USER pm2 restart maddux --update-env)"
else
  echo "Keeping the existing $ENV_FILE"
fi
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"

# Email (Approve and send, change-request alerts). Asks only when no Resend key is set yet.
if [ -t 0 ] && [ -z "$(grep -E '^RESEND_API_KEY=.' "$ENV_FILE" || true)" ]; then
  bash "$APP_DIR/deploy/email-setup.sh" --no-restart || warn "Email setup didn't finish. Run it later: sudo bash $APP_DIR/deploy/email-setup.sh"
fi

say "Installing dependencies and building (this takes a minute or two)"
cd "$APP_DIR"
sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && npm ci --no-audit --no-fund && NEXT_TELEMETRY_DISABLED=1 npm run build"

say "Starting Maddux with pm2 on 127.0.0.1:$PORT"
sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && . '$ENV_FILE' && set +a && (pm2 describe maddux >/dev/null 2>&1 && pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs) && pm2 save"
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" >/dev/null
systemctl enable "pm2-$APP_USER" >/dev/null 2>&1 || true

say "Configuring nginx for $DOMAIN"
if ss -ltnp 2>/dev/null | grep -E ':80\s' | grep -vq nginx; then
  warn "Something other than nginx is listening on port 80:"
  ss -ltnp | grep -E ':80\s' || true
  warn "nginx may fail to start until that service is stopped or moved."
fi
cat > "/etc/nginx/sites-available/$DOMAIN" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;

    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 300s;
    }

    # Proposal generation streams; don't buffer it.
    location /api/generate {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }
}
EOF
ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
nginx -t
systemctl enable --now nginx
systemctl reload nginx

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  say "Opening ports 80 and 443 in ufw"
  ufw allow 'Nginx Full' || true
fi

say "Checking DNS for $DOMAIN"
PUBLIC_IP="$(curl -fsS4 https://api.ipify.org || true)"
DNS_IP="$(dig +short A "$DOMAIN" | tail -n1 || true)"
echo "This server: ${PUBLIC_IP:-unknown}   $DOMAIN points to: ${DNS_IP:-nothing yet}"

if [ -n "$PUBLIC_IP" ] && [ "$PUBLIC_IP" = "$DNS_IP" ]; then
  say "Getting a free HTTPS certificate from Let's Encrypt"
  if [ -d "/etc/letsencrypt/live/$DOMAIN" ]; then
    certbot --nginx -d "$DOMAIN" --non-interactive --redirect --keep-until-expiring || warn "certbot didn't finish; the site still works over http."
  else
    EMAIL="${CERTBOT_EMAIL:-}"
    if [ -z "$EMAIL" ] && [ -t 0 ]; then
      read -rp "Email for certificate expiry notices (Enter to skip): " EMAIL || true
    fi
    echo "Requesting a certificate means agreeing to the Let's Encrypt Subscriber Agreement: https://letsencrypt.org/repository/"
    if [ -n "$EMAIL" ]; then
      certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect || warn "certbot failed; the site still works over http. Re-run this script once DNS has settled."
    else
      certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || warn "certbot failed; the site still works over http. Re-run this script once DNS has settled."
    fi
  fi
else
  warn "DNS doesn't point here yet, so HTTPS was skipped. Add an A record for $DOMAIN -> ${PUBLIC_IP:-your server IP}, wait a few minutes, then run this script again."
fi

say "Health check"
sleep 2
curl -fsS "http://127.0.0.1:$PORT/api/health" && echo || warn "The app didn't answer yet. Check: sudo -u $APP_USER pm2 logs maddux"

say "Done. Visit https://$DOMAIN"
echo "Logs:     sudo -u $APP_USER pm2 logs maddux"
echo "Restart:  sudo -u $APP_USER pm2 restart maddux --update-env"
echo "Update:   sudo bash $APP_DIR/deploy/setup.sh"
echo "Edit link for a saved proposal:  sudo bash $APP_DIR/deploy/edit-link.sh <proposal-id>"
echo "Email settings (Resend):          sudo bash $APP_DIR/deploy/email-setup.sh"
}

main "$@"
