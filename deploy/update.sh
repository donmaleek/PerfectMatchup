#!/usr/bin/env bash
# Deploy a new version: pull the latest code (if this is a git checkout) and rebuild.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d .git ] && git pull --ff-only
# Servers set up before calls existed: add the call relay's secret once.
if ! grep -q '^TURN_SECRET=' .env || grep -q '^TURN_SECRET=change-me' .env; then
  sed -i '/^TURN_SECRET=/d' .env; echo "TURN_SECRET=$(openssl rand -hex 32)" >> .env
  echo "Added TURN_SECRET for voice and video calls. Open ports 3478 (tcp+udp) and 49160-49200/udp in your firewall."
fi
./deploy/backup.sh
docker compose up -d --build
docker image prune -f >/dev/null
echo "Updated."
