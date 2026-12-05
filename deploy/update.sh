#!/usr/bin/env bash
# Ship a new version to every customer: get the latest code, rebuild, restart, check health.
# Database changes are applied automatically when the app starts. Open apps show "A new version is ready".
#   sudo ./deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."
echo "==> Backing up the database first"
mkdir -p backups
docker compose exec -T db pg_dump -U onepayroll onepayroll | gzip > "backups/before-update-$(date +%F-%H%M).sql.gz"
echo "==> Getting the latest code"
git pull --ff-only
echo "==> Rebuilding"
GIT_SHA="$(git rev-parse --short HEAD)" docker compose up -d --build app
for i in $(seq 1 60); do
  if docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health; then echo; echo "==> Updated to $(git log -1 --format='%h %s')"; echo "Now post a note for customers in Admin -> Updates."; exit 0; fi
  sleep 3
done
echo "The new version didn't become healthy. See: docker compose logs app" >&2
echo "To go back to the previous version: git reset --hard ORIG_HEAD && docker compose up -d --build app" >&2
exit 1
