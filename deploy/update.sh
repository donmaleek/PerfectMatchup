#!/usr/bin/env bash
# Deploy a new version: pull the latest code (if this is a git checkout) and rebuild.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d .git ] && git pull --ff-only
./deploy/backup.sh
docker compose up -d --build
docker image prune -f >/dev/null
echo "Updated."
