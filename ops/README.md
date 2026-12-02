# ops

Scripts that run on the production VPS, outside the app containers.

| File | Purpose |
|---|---|
| `backup.sh` | Nightly Postgres backup: dump, verify, encrypt, checksum, upload to Cloudflare R2 |
| `backup.cron` | Cron entry that runs it at 23:00 UTC (02:00 EAT) |
| `RESTORE.md` | Step-by-step guide to restoring from an encrypted dump |

Restoring a backup: [RESTORE.md](RESTORE.md). Background and retention: `docs/operations/storage-and-backups.mdx`; incident procedure: `docs/operations/runbook.mdx`.

## What the backup does

1. `pg_dump --format=custom` inside the running `db` container.
2. Fails if the dump is under 10 KB, then runs `pg_restore --list` to prove the archive is valid.
3. Encrypts it with `gpg` (symmetric) and writes a SHA-256 checksum of the encrypted file.
4. Uploads `err-<stamp>.dump.gpg` and `.sha256` to `r2:err-backup/daily/` (also to `monthly/` on the 1st).
5. Pings the Uptime Kuma heartbeat. A failure posts the failing step to Discord and skips the heartbeat.

Temp files live in a private `mktemp` directory and are deleted on exit.

## Setup (once, on the VPS, as `root`, in the repo checkout at `/root/www/enterprise-risk-register`)

### 1. Get the script onto the VPS

The script is part of the repo and runs from the checkout. Use the existing checkout, or clone one:

```bash
# already have it:
cd /root/www/enterprise-risk-register && git pull

# first time:
mkdir -p /root/www && git clone https://github.com/VWanyungu/synergetic-err.git /root/www/enterprise-risk-register
cd /root/www/enterprise-risk-register
```

`ops/` is on the `staging` branch until it is merged to `main`. Until then, check that branch out (`git checkout staging && git pull`). The deploy job runs `git reset --hard origin/main`, which removes `ops/` from a `main`-based checkout until the merge, so don't rely on it before then.

### 2. Cloudflare R2

- Create a private bucket `err-backup` (no custom domain).
- Create a token `err-backup-writer` with **Object Read & Write** on that bucket only. Keep it separate from the app's token.
- Add lifecycle rules: delete `daily/` after 30 days, `monthly/` after 365 days. The script never deletes anything.

### 3. Install tools

```bash
sudo apt install -y gpg curl
curl https://rclone.org/install.sh | sudo bash
```

### 4. Configure rclone

`~/.config/rclone/rclone.conf`:

```ini
[r2]
type = s3
provider = Cloudflare
access_key_id = <err-backup-writer key>
secret_access_key = <err-backup-writer secret>
endpoint = https://<account-id>.r2.cloudflarestorage.com
acl = private
```

Check it: `rclone ls r2:err-backup` should list the bucket contents (empty at first, no error). Do not use `rclone lsd r2:`: it calls ListBuckets, which a bucket-scoped token is not allowed to do.

### 5. Encryption passphrase

```bash
umask 077
openssl rand -base64 32 > /root/www/enterprise-risk-register/ops/backup.passphrase
```

Copy the passphrase into the team password manager and keep an offline copy. **Without it the backups cannot be restored.**

### 6. Add to `/root/www/enterprise-risk-register/.env`

```bash
GPG_PASSPHRASE_FILE=/root/www/enterprise-risk-register/ops/backup.passphrase   # required
BACKUP_HEARTBEAT_URL="https://<kuma-host>/api/push/<token>?status=up&msg=OK&ping="   # optional, keep the quotes
DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..."                            # optional, failure alerts
```

Create the Push monitor in Uptime Kuma first (name `Nightly backup`, interval 93600 s). See `monitoring/README.md`.

### 7. Make it executable and install the cron entry

The script runs in place from the checkout, so there is nothing to copy. `ops/backup.passphrase` is git-ignored by `ops/.gitignore`.

```bash
cd /root/www/enterprise-risk-register
chmod 700 ops/backup.sh
crontab -l 2>/dev/null; crontab ops/backup.cron   # the second command REPLACES root's crontab; use `crontab -e` if it already has entries
```

### 8. Run it once and verify

```bash
ops/backup.sh
rclone ls r2:err-backup/daily | tail -2
```

Expect `backup ok: err-<stamp>.dump.gpg`, two files in R2, and the Kuma monitor turning green. Then do a scratch restore (see `docs/operations/storage-and-backups.mdx#restore`) to prove the passphrase and archive work. Repeat monthly.

## Updating

`git pull` in the checkout updates the script. Keep it executable (`chmod 700 ops/backup.sh`).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `GPG_PASSPHRASE_FILE is not set` | Missing from `.env` |
| `dump too small` | Wrong `DB_NAME`/`DB_USER`, or the `db` container is not running |
| `rclone` error on upload | Wrong token, endpoint or bucket name; check with `rclone ls r2:err-backup` |
| Kuma monitor is red | The backup failed or cron did not run: `tail ops/backup.log` |
