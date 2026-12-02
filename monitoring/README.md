# monitoring

Config for the metrics and alerting stack. It runs separately from the app, so it can be stopped without touching the register.

Stack file: `docker-compose.monitoring.yml` (repo root). Plan, alert thresholds and routine: `docs/operations/monitoring.mdx`.

| Path | Purpose |
|---|---|
| `prometheus.yml` | Scrape jobs: backend `/metrics`, node-exporter, cAdvisor, Postgres and Redis exporters |
| `rules.yml` | Alert rules: `TargetDown`, `HighErrorRate`, `DiskNearlyFull`, `PoolExhaustion` |
| `alertmanager.yml` | Sends alerts to Discord |
| `grafana/provisioning/` | Auto-registers Prometheus as Grafana's data source |
| `secrets/` | Git-ignored: holds the two secret files below |

Uptime Kuma and the backup heartbeat are not in this stack. See the end of this file.

## Setup (on the VPS, from the repo root)

### 1. Prerequisites

The app stack must already be running: the compose file joins its networks, `enterprise-risk-register_err-network` (the app's) and `internet-facing` (Caddy's). Confirm the names, and fix them in the compose file if they differ:

```bash
docker network ls | grep -E "err-network|internet-facing"
```

### 2. Secrets

```bash
# Must equal METRICS_TOKEN in the app's .env, or the backend scrape returns 401
printf '%s' "<METRICS_TOKEN value>" > monitoring/secrets/err-metrics-token

# Discord channel #err-alerts: Channel settings > Integrations > Webhooks > New webhook
printf '%s' "https://discord.com/api/webhooks/..." > monitoring/secrets/discord-webhook
chmod 600 monitoring/secrets/*
```

No trailing newline (`printf '%s'`, not `echo`). These files are git-ignored; keep copies in the password manager.

### 3. Environment

In `.env` next to the compose file:

```bash
GRAFANA_ADMIN_PASSWORD=<strong password>     # required
GRAFANA_URL=https://grafana.synergetic-consulting.co.ke   # optional, this is the default
DB_USER=...  DB_PASSWORD=...  DB_NAME=...    # same values the app uses; the Postgres exporter connects with them
```

### 4. Start

```bash
docker compose -f docker-compose.monitoring.yml up -d
docker compose -f docker-compose.monitoring.yml ps
```

### 5. Expose Grafana

Grafana joins the `caddy` network but publishes no port. Add a site block to the Caddyfile that reverse-proxies `grafana.synergetic-consulting.co.ke` to `grafana:3000`, and reload Caddy. Prometheus and Alertmanager are not published and stay private.

### 6. Verify

```bash
docker compose -f docker-compose.monitoring.yml exec prometheus wget -qO- http://localhost:9090/api/v1/targets | grep -o '"health":"[a-z]*"' | sort | uniq -c
```

All five jobs should be `up`. In Grafana, sign in as `admin`, check **Connections > Data sources > Prometheus**, then import community dashboards: Node Exporter Full (1860), cAdvisor, PostgreSQL and Redis.

Test each alert once by causing it (for example `docker stop err-backend`) and confirm it lands in Discord.

## Changing config

Edit the file, then restart the affected service. Prometheus can reload without a restart:

```bash
docker compose -f docker-compose.monitoring.yml exec prometheus kill -HUP 1
docker compose -f docker-compose.monitoring.yml restart alertmanager
```

Validate rules before applying: `docker run --rm -v "$PWD/monitoring:/m" --entrypoint promtool prom/prometheus:v3.0.1 check rules /m/rules.yml`.

## Uptime Kuma (separate)

Run it on a different machine from the VPS it watches, otherwise an outage takes the monitor down too. Create these monitors, checking every 60 s with 2 retries:

| Monitor | Type | Pass when |
|---|---|---|
| Site | HTTPS keyword on `/login` | 200 and the word `Welcome` |
| API health | HTTPS json-query on `/health` | `status` is not `down` |
| API degraded | same URL | `status` equals `ok` (ticket severity) |
| TLS certificate | certificate expiry | alert 21 days before |
| Nightly backup | **Push**, interval 93600 s | its push URL goes in the app `.env` as `BACKUP_HEARTBEAT_URL` (see `ops/README.md`) |

Add the Discord webhook as a notification in Kuma too.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `err-backend` target is `401` | `err-metrics-token` does not match `METRICS_TOKEN` |
| `err-backend` target is `down` | Prometheus cannot reach `err-backend:8080`: wrong `err-network` name or backend stopped |
| Compose fails on a network | Names in the `networks:` block differ from `docker network ls` |
| cAdvisor series have no container name | Needs `privileged`, `/dev/kmsg` and the containerd socket, already in the compose file |
| No Discord alerts | Webhook file has a trailing newline or wrong URL; check `docker compose -f docker-compose.monitoring.yml logs alertmanager` |
