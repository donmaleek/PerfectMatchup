#!/usr/bin/env bash
# Backs up the database and uploaded photos to ./backups, keeping the last 14 days.
# Copy the backups folder off the server regularly (for example with rclone to object storage).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
docker compose exec -T db pg_dump -U perfectmatch -Fc perfectmatch > "backups/db-$stamp.dump"
docker compose run --rm -T --no-deps -v "$(pwd)/backups:/backup" --entrypoint sh api -c "tar czf /backup/uploads-$stamp.tgz -C /data uploads"
find backups -type f -mtime +14 -delete
echo "Backup $stamp done"
