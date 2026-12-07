#!/usr/bin/env bash
# Nightly Postgres backup to Cloudflare R2. Runs in place from the repo checkout (ops/), as the user that owns the checkout.
# Needs rclone (an [r2] remote) and gpg on the host. See docs/operations/storage-and-backups.mdx. Schedule with ops/backup.cron.
# .env must define DB_USER, DB_NAME and GPG_PASSPHRASE_FILE (path to a file holding the passphrase, mode 600).
# Optional in .env: BACKUP_HEARTBEAT_URL (Uptime Kuma push URL), DISCORD_WEBHOOK_URL (failure alerts).
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."   # repo root: holds .env and the compose files
set -a; . ./.env; set +a
: "${GPG_PASSPHRASE_FILE:?GPG_PASSPHRASE_FILE is not set}"

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
NAME="err-${STAMP}.dump.gpg"
TMP=$(mktemp -d /tmp/err-backup.XXXXXX)   # mode 700
trap 'rm -rf "$TMP"' EXIT

STEP=setup
on_error() {
  echo "backup FAILED at step: $STEP" >&2
  [ -z "${DISCORD_WEBHOOK_URL:-}" ] || curl -fsS -H 'content-type: application/json' \
    -d "{\"content\":\"err-backup FAILED at step: ${STEP}\"}" "$DISCORD_WEBHOOK_URL" > /dev/null || true
}
trap on_error ERR

STEP="pg_dump"   # custom format: compressed, and restorable table by table with pg_restore
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --format=custom > "$TMP/dump"

STEP="size check"   # a dump under 10 KB is almost certainly an error, not a database
[ "$(stat -c%s "$TMP/dump")" -gt 10240 ] || { echo "dump too small" >&2; false; }

STEP="pg_restore --list"   # proves the archive is structurally valid
docker compose exec -T db pg_restore --list < "$TMP/dump" > /dev/null

STEP="encrypt"
gpg --batch --yes --pinentry-mode loopback --passphrase-file "$GPG_PASSPHRASE_FILE" \
  --symmetric -o "$TMP/$NAME" "$TMP/dump"

STEP="checksum"   # of the encrypted file, so it can be verified before decrypting
(cd "$TMP" && sha256sum "$NAME" > "$NAME.sha256")

STEP="upload"
for f in "$NAME" "$NAME.sha256"; do
  rclone copyto "$TMP/$f" "r2:err-backup/daily/$f" --s3-no-check-bucket
  # Keep the 1st-of-month backup for 12 months (R2 lifecycle rule on monthly/)
  if [ "$(date -u +%d)" = "01" ]; then
    rclone copyto "r2:err-backup/daily/$f" "r2:err-backup/monthly/$f"
  fi
done

STEP="heartbeat"   # silence means the backup did not complete
[ -z "${BACKUP_HEARTBEAT_URL:-}" ] || curl -fsS "$BACKUP_HEARTBEAT_URL" > /dev/null
echo "backup ok: $NAME"
