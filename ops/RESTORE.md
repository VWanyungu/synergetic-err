# Restoring from an encrypted backup

Backups are `err-<stamp>.dump.gpg` files in `r2:err-backup/daily/` (and `monthly/`), each with an `.sha256` checksum beside it. A file is a gpg-encrypted `pg_dump --format=custom` archive, restored with `pg_restore`. Produced by [backup.sh](backup.sh); setup in [README.md](README.md).

All commands run on the VPS as `root` in the repo checkout. You need:

- the gpg passphrase (the file at `GPG_PASSPHRASE_FILE`, or your password-manager copy)
- rclone configured with the `r2` remote
- the `db` container running

**Always restore into a scratch database first and look at the data.** Only replace production after agreeing it with the business owner: everything entered since the backup is lost.

## 0. Set up your shell

```bash
cd /root/www/enterprise-risk-register
set -a; . ./.env; set +a                      # DB_USER, DB_NAME, GPG_PASSPHRASE_FILE
umask 077
WORK=$(mktemp -d /tmp/err-restore.XXXXXX)
```

The decrypted dump holds every user's name and email and all risk content. It lives only in `$WORK`, which you delete in step 5.

If the passphrase file is gone, write the password-manager copy to a file first: `printf '%s' '<passphrase>' > "$WORK/pass"` and set `GPG_PASSPHRASE_FILE="$WORK/pass"`. It is deleted in step 5.

## 1. Choose and fetch the backup

```bash
rclone lsf r2:err-backup/daily | grep -v sha256 | sort | tail -7    # newest last
STAMP=<e.g. 20261202T230001Z>                                       # from the list above
rclone copyto r2:err-backup/daily/err-$STAMP.dump.gpg        $WORK/err-$STAMP.dump.gpg
rclone copyto r2:err-backup/daily/err-$STAMP.dump.gpg.sha256 $WORK/err-$STAMP.dump.gpg.sha256
```

Older than 30 days? Use `r2:err-backup/monthly/` (1st of each month, kept 12 months).

## 2. Verify and decrypt

```bash
(cd $WORK && sha256sum -c err-$STAMP.dump.gpg.sha256)     # must print: err-<stamp>.dump.gpg: OK
gpg --batch --yes --pinentry-mode loopback --passphrase-file "$GPG_PASSPHRASE_FILE" \
    -o $WORK/restore.dump -d $WORK/err-$STAMP.dump.gpg
docker compose exec -T db pg_restore --list < $WORK/restore.dump | head -20
```

Expect a table of contents listing tables, not an error. If the checksum fails, the download or the stored file is damaged: fetch again, or use the previous night's backup.

## 3. Restore into a scratch database (safe, always do this first)

```bash
docker compose exec -T db psql -U "$DB_USER" -d postgres -c 'DROP DATABASE IF EXISTS err_restore;'
docker compose exec -T db psql -U "$DB_USER" -d postgres -c 'CREATE DATABASE err_restore;'
docker compose exec -T db pg_restore -U "$DB_USER" -d err_restore --no-owner < $WORK/restore.dump

docker compose exec -T db psql -U "$DB_USER" -d err_restore -c \
  "select (select count(*) from risks) risks, (select count(*) from users) users, (select max(created_at) from risks) newest;"
```

Check that the counts look right and `newest` is close to the backup time. Warnings about missing roles are harmless (`--no-owner`); errors about missing tables are not.

This is also the **monthly restore test**. Write the date and result in the runbook log: an untested backup is an assumption.

If you only needed some data (one table, one deleted risk), stop here and copy it out of `err_restore`:

```bash
docker compose exec -T db psql -U "$DB_USER" -d err_restore -c "select * from risks where id = <id>;"
```

or restore a single table instead of everything: `pg_restore -U "$DB_USER" -d err_restore --no-owner -t risks < $WORK/restore.dump`.

## 4. Replace production (only after sign-off)

```bash
# 4a. Stop writes
docker compose stop backend frontend

# 4b. Safety copy of what is there now, even if damaged
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom > $WORK/pre-restore.dump
ls -l $WORK/pre-restore.dump          # keep this until you are sure; copy it off the server if it matters

# 4c. Replace the database (FORCE drops open connections, e.g. the metrics exporter)
docker compose exec -T db psql -U "$DB_USER" -d postgres -c "DROP DATABASE \"$DB_NAME\" WITH (FORCE);"
docker compose exec -T db psql -U "$DB_USER" -d postgres -c "CREATE DATABASE \"$DB_NAME\";"
docker compose exec -T db pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner < $WORK/restore.dump

# 4d. Start the app on an image that matches the backup's schema
IMAGE_TAG=<sha-matching-the-backup> docker compose up -d
docker compose exec backend wget -qO- http://localhost:8080/health
```

- If the backup is older than the running image, the backend runs its migrations on start and brings the schema forward.
- If a release was rolled back, use that release's image tag.
- `/health` must report `status: ok` and `migrations.pending: 0`.

Afterwards: sign in, open the dashboard and a recent risk, and tell users which window of changes was lost (from the backup time to the incident). Redis holds only caches and revoked-token markers, so nothing needs restoring there; users may be signed out.

## 5. Clean up

Delete the decrypted files and the scratch database. Keep `pre-restore.dump` only if you copied it somewhere safe.

```bash
shred -u $WORK/restore.dump $WORK/pre-restore.dump $WORK/pass 2>/dev/null; rm -rf $WORK
docker compose exec -T db psql -U "$DB_USER" -d postgres -c 'DROP DATABASE IF EXISTS err_restore;'
```

## Restoring onto a new server

1. Install Docker, `rclone` and `gpg`, and clone the repo to `/root/www/enterprise-risk-register`.
2. Recreate `.env` from the password manager, `~/.config/rclone/rclone.conf` with the `r2` remote, and the passphrase file.
3. Create the shared network (`docker network create internet-facing`) and start only the database: `docker compose up -d db`.
4. Follow steps 0 to 2 above, then step 4c (skip 4a and 4b: there is nothing to stop or save yet).
5. Start everything: `docker compose up -d`, then follow the deployment guide for Caddy and DNS.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `sha256sum: WARNING: 1 computed checksum did NOT match` | Damaged download or file. Fetch again; if it persists, use the previous night's backup. |
| `gpg: decryption failed: Bad session key` | Wrong passphrase. Try the password-manager copy, or an earlier passphrase if it was ever rotated. |
| `gpg: no valid OpenPGP data found` | The file is not a `.dump.gpg` (partial or wrong download). Compare sizes in `rclone ls`. |
| No passphrase available at all | The backups cannot be decrypted. There is no recovery. This is why a copy lives in the password manager. |
| `pg_restore: error: input file is too short` | Truncated dump. Use another backup. |
| `database "..." is being accessed by other users` | Use `DROP DATABASE ... WITH (FORCE)` as above, and make sure `backend` is stopped. |
| `role "..." does not exist` warnings | Harmless with `--no-owner`. |
| `/health` shows pending migrations after restore | The image is newer than the backup. It migrates on start; wait, then re-check. |
