#!/usr/bin/env bash
# OnePayroll one-command server install, for a fresh Ubuntu 22.04/24.04 server.
#
#   sudo ./deploy/install.sh app.yourdomain.co.zm you@yourdomain.co.zm
#
# It installs Docker, opens the firewall for web traffic, writes .env with strong random secrets
# (only the first time), builds and starts OnePayroll with HTTPS, and prints the one-time link
# for the first One Digital admin. Safe to run again: it never overwrites an existing .env.
set -euo pipefail

DOMAIN="${1:-}"
ADMIN_EMAIL="${2:-}"
cd "$(dirname "$0")/.."

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run it with sudo: sudo ./deploy/install.sh $*"

if [ ! -f .env ]; then
  [ -n "$DOMAIN" ] && [ -n "$ADMIN_EMAIL" ] || die "give the web address and your email, e.g. sudo ./deploy/install.sh app.onepayroll.co.zm you@onedigital.co.zm"
  [[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "\"$DOMAIN\" doesn't look like a web address (no https://, no slash)"
  [[ "$ADMIN_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || die "\"$ADMIN_EMAIL\" isn't an email address"
fi

say "Installing Docker (if needed)"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y -qq curl ca-certificates >/dev/null
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || die "Docker Compose is missing. Run: apt-get install -y docker-compose-plugin"

say "Opening the firewall for SSH and web traffic"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
fi

# A small server needs swap to build the app without running out of memory.
if [ "$(swapon --show | wc -l)" = 0 ] && [ "$(free -m | awk '/Mem:/{print $2}')" -lt 6000 ]; then
  say "Adding 2 GB of swap for the build"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if [ -f .env ]; then
  say "Keeping the existing .env"
else
  say "Writing .env with new random secrets"
  cp .env.example .env
  set_env() { sed -i "s|^$1=.*|$1=$2|" .env; }
  set_env APP_URL "https://$DOMAIN"
  set_env DOMAIN "$DOMAIN"
  set_env APP_SECRET "$(openssl rand -hex 48)"
  set_env POSTGRES_PASSWORD "$(openssl rand -hex 24)"
  set_env ADMIN_EMAIL "$ADMIN_EMAIL"
  set_env SUPPORT_EMAIL "$ADMIN_EMAIL"
  chmod 600 .env
  echo "Saved. Add email (SMTP_URL), SUPPORT_WHATSAPP and SMS keys later with: nano .env"
fi
getenv() { grep -m1 "^$1=" .env | cut -d= -f2- | tr -d '"'; }
DOMAIN="$(getenv DOMAIN)"; ADMIN_EMAIL="$(getenv ADMIN_EMAIL)"

say "Checking that $DOMAIN points to this server"
ME="$(curl -fsS4 https://api.ipify.org || true)"
DNS="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
if [ -n "$ME" ] && [ "$ME" != "$DNS" ]; then
  echo "Warning: $DOMAIN points to '${DNS:-nothing}', but this server is $ME."
  echo "Add a DNS A record for $DOMAIN -> $ME. HTTPS starts working a few minutes after it does."
fi

say "Building and starting OnePayroll (the first build takes 5-10 minutes)"
GIT_SHA="$( (git rev-parse --short HEAD 2>/dev/null) || date +%s )" docker compose up -d --build

say "Waiting for the app to start"
for i in $(seq 1 60); do
  if docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 3
done
[ "${ok:-}" = 1 ] || die "the app didn't start. See: docker compose logs app"

LINK="$(docker compose logs app 2>/dev/null | grep -o 'https\?://[^ ]*/set-password/[^ ]*' | tail -1 || true)"
say "OnePayroll is running at https://$DOMAIN"
if [ -n "$LINK" ]; then
  echo "First admin ($ADMIN_EMAIL): open this link within 24 hours, choose a password,"
  echo "then scan the QR code with an authenticator app:"
  echo
  echo "  $LINK"
else
  echo "Admin panel: https://$DOMAIN/admin (an admin already exists)."
fi
echo
echo "Updates later: sudo ./deploy/update.sh"
