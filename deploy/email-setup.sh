#!/usr/bin/env bash
# Turn on email for Maddux (Approve and send, and change-request alerts) with Resend.
#
#   sudo bash /opt/maddux/deploy/email-setup.sh          # asks only for what isn't set yet
#   sudo bash /opt/maddux/deploy/email-setup.sh --reset  # asks for the key and address again
#
# Stores RESEND_API_KEY and MADDUX_EMAIL_FROM in the server's env file (mode 600) and restarts
# the app. The key is read with hidden input and never printed.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/maddux}"
APP_USER="${APP_USER:-maddux}"
ENV_FILE="$APP_DIR/.env.production"
RESET=0
NO_RESTART=0
for arg in "$@"; do
  case "$arg" in
    --reset) RESET=1 ;;
    --no-restart) NO_RESTART=1 ;;
  esac
done

say()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!!  %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mxx  %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (sudo bash $0)."
[ -f "$ENV_FILE" ] || die "No $ENV_FILE yet. Run deploy/setup.sh first."
[ -t 0 ] || die "This asks for your Resend API key, so run it in a terminal."

current() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }

# Replace KEY=... in the env file, or add it. The value is passed through the environment, not the command line.
set_env() {
  KEY_NAME="$1" KEY_VALUE="$2" python3 - "$ENV_FILE" <<'PY'
import os, sys
path, name, value = sys.argv[1], os.environ["KEY_NAME"], os.environ["KEY_VALUE"]
lines = open(path).read().splitlines()
out, done = [], False
for line in lines:
    if line.startswith(name + "="):
        if not done:
            out.append(f"{name}={value}")
            done = True
        continue
    out.append(line)
if not done:
    out.append(f"{name}={value}")
open(path, "w").write("\n".join(out) + "\n")
PY
}

say "Email for Maddux (Resend)"

KEY="$(current RESEND_API_KEY)"
if [ -n "$KEY" ] && [ "$RESET" -eq 0 ]; then
  echo "Keeping the Resend API key that's already set."
else
  echo "Paste your Resend API key (starts with re_; input is hidden), or press Enter to skip:"
  read -rs KEY || true
  echo
  KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
  if [ -z "$KEY" ]; then
    warn "No key entered. Email stays off; Maddux falls back to copying the client link."
    exit 0
  fi
  case "$KEY" in re_*) ;; *) warn "That doesn't start with re_. Saving it anyway; the test below will tell." ;; esac
  set_env RESEND_API_KEY "$KEY"
fi

FROM="$(current MADDUX_EMAIL_FROM)"
if [ -n "$FROM" ] && [ "$RESET" -eq 0 ]; then
  echo "Sending address: $FROM"
else
  while :; do
    read -rp "Sending address, on a domain you verified in Resend (for example proposals@phineas.cloud): " FROM || true
    FROM="$(printf '%s' "$FROM" | tr -d '[:space:]')"
    if printf '%s' "$FROM" | grep -Eq '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'; then break; fi
    warn "Type a plain address like proposals@phineas.cloud (no name or brackets)."
  done
  set_env MADDUX_EMAIL_FROM "$FROM"
fi
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"

say "Checking the sending domain with Resend"
DOMAIN_PART="${FROM##*@}"
RESP="$(printf 'Authorization: Bearer %s\n' "$KEY" | curl -sS -H @- -w '\n%{http_code}' https://api.resend.com/domains || true)"
CODE="$(printf '%s' "$RESP" | tail -n1)"
BODY="$(printf '%s' "$RESP" | sed '$d')"
if [ "$CODE" = "200" ]; then
  STATUS="$(DOMAIN_PART="$DOMAIN_PART" python3 -c '
import json, os, sys
want = os.environ["DOMAIN_PART"].lower()
try:
    data = json.loads(sys.stdin.read()).get("data", [])
except Exception:
    data = []
match = [d for d in data if str(d.get("name", "")).lower() == want]
print(match[0].get("status", "unknown") if match else "missing")
' <<<"$BODY")"
  case "$STATUS" in
    verified) echo "Resend says $DOMAIN_PART is verified. Good." ;;
    missing) warn "$DOMAIN_PART isn't in your Resend account. Add and verify it in Resend (Domains), or rerun with --reset and use an address on a domain you've verified." ;;
    *) warn "Resend says $DOMAIN_PART is '$STATUS'. Emails will fail until its DNS records are verified in Resend (Domains)." ;;
  esac
elif [ "$CODE" = "401" ] || [ "$CODE" = "403" ]; then
  echo "This key can only send (it can't list domains), so I'll check by sending a test instead."
else
  warn "Couldn't reach Resend to check (HTTP ${CODE:-none}). Carrying on."
fi

read -rp "Send a test email now? Type an address you own, or press Enter to skip: " TEST_TO || true
TEST_TO="$(printf '%s' "$TEST_TO" | tr -d '[:space:]')"
if [ -n "$TEST_TO" ]; then
  PAYLOAD="$(FROM="$FROM" TO="$TEST_TO" python3 -c '
import json, os
print(json.dumps({
  "from": "Maddux <%s>" % os.environ["FROM"],
  "to": [os.environ["TO"]],
  "subject": "Maddux email test",
  "text": "Email from Maddux is working. Approve and send will email proposals from this address.",
}))')"
  RESP="$(printf 'Authorization: Bearer %s\nContent-Type: application/json\n' "$KEY" | curl -sS -H @- -w '\n%{http_code}' -d "$PAYLOAD" https://api.resend.com/emails || true)"
  CODE="$(printf '%s' "$RESP" | tail -n1)"
  if [ "$CODE" = "200" ]; then
    echo "Sent. Check $TEST_TO (and its spam folder)."
  else
    warn "Resend refused the test (HTTP ${CODE:-none}): $(printf '%s' "$RESP" | sed '$d' | head -c 300)"
    warn "Fix it in Resend, then rerun this script with --reset if the key or address was wrong."
  fi
fi
unset KEY

if [ "$NO_RESTART" -eq 0 ]; then
  say "Restarting Maddux with the new settings"
  sudo -u "$APP_USER" -H bash -c "cd '$APP_DIR' && set -a && . '$ENV_FILE' && set +a && pm2 reload ecosystem.config.cjs --update-env && pm2 save" >/dev/null
  sleep 2
  PORT_NUM="$(current PORT)"
  curl -fsS "http://127.0.0.1:${PORT_NUM:-3077}/api/health" && echo || warn "The app didn't answer yet. Check: sudo -u $APP_USER pm2 logs maddux"
fi
say "Email is on. Approve and send in the editor now emails your client."
