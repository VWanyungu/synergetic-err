#!/usr/bin/env bash
# Nightly Postgres backup to Cloudflare R2. Install on the VPS as /opt/err/backup.sh (mode 700, owner deploy).
# Needs rclone with an [r2] remote; see docs/operations/storage-and-backups.mdx. Schedule with ops/backup.cron.
set -euo pipefail
cd /var/www/synergetic-err
set -a; . ./.env; set +a

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
FILE="/tmp/err-${STAMP}.sql.gz"
trap 'rm -f "$FILE"' EXIT

# Consistent logical dump, taken inside the running database container
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --format=plain | gzip -9 > "$FILE"

# A dump under 10 KB is almost certainly an error, not a database
[ "$(stat -c%s "$FILE")" -gt 10240 ] || { echo "dump too small" >&2; exit 1; }

rclone copyto "$FILE" "r2:err-backups/daily/err-${STAMP}.sql.gz" --s3-no-check-bucket

# Keep the 1st-of-month dump for 12 months (R2 lifecycle rule on monthly/)
if [ "$(date -u +%d)" = "01" ]; then
  rclone copyto "r2:err-backups/daily/err-${STAMP}.sql.gz" "r2:err-backups/monthly/err-${STAMP}.sql.gz"
fi

# Tell the monitor it worked. Silence means it did not.
[ -z "${BACKUP_HEARTBEAT_URL:-}" ] || curl -fsS "$BACKUP_HEARTBEAT_URL" > /dev/null
echo "backup ok: err-${STAMP}.sql.gz"
