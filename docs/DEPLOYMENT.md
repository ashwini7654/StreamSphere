# StreamSphere Deployment, Observability & Backup Guide

## 1. Production-Like Docker Compose Deployment

1. Copy `.env.prod.example` to `.env.prod` and populate all secrets (`POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PLAYBACK_SIGNING_SECRET`, `PAYMENT_WEBHOOK_SECRET`).
2. Validate the production compose configuration:
   ```powershell
   docker compose --env-file .env.prod.example -f infra/docker-compose.prod.yml config -q
   ```
3. Build and start the stack:
   ```powershell
   docker compose --env-file .env.prod -f infra/docker-compose.prod.yml up -d --build
   ```
4. Run database migrations against the production Postgres container:
   ```powershell
   docker compose --env-file .env.prod -f infra/docker-compose.prod.yml exec api npm run db:migrate
   ```

### Network & Resource Isolation
- `postgres` and `redis` are attached strictly to the `internal` Docker network (`internal: true`) with zero host port exposure.
- `reverse-proxy` (Nginx) bridges `edge` and `internal`, routing:
  - `/` -> `web:3000`
  - `/api/` -> `api:4000`
  - `/media-api/` -> `media-python:8000`
- `media-python` (`1.50` CPU / `1536M` RAM) and `media-worker` (`2.00` CPU / `2048M` RAM) are bounded via `deploy.resources.limits`.

## 2. Observability (Prometheus)
- Prometheus scrapes `api:4000/metrics` and `media-python:8000/metrics` every `15s` via `infra/prometheus/prometheus.yml`.
- Prometheus UI is available on port `9090`.

## 3. PostgreSQL Backup & Restore

### Create a Timestamped Backup
**Windows PowerShell:**
```powershell
.\infra\scripts\backup-db.ps1
```
**Linux / Git Bash:**
```bash
./infra/scripts/backup-db.sh
```

### Restore & Verify a Backup
**Windows PowerShell:**
```powershell
.\infra\scripts\restore-db.ps1 -BackupFile infra\backups\streamsphere-YYYYMMDD-HHMMSS.sql
```
**Linux / Git Bash:**
```bash
./infra/scripts/restore-db.sh infra/backups/streamsphere-YYYYMMDD-HHMMSS.sql
```
Verify row counts after restore:
```powershell
docker exec streamsphere-postgres psql -U streamsphere -d streamsphere -c "SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM content_items;"
```

## 4. Verified Evidence Snapshot (2026-12-29)
- **Backup & Restore (`backup-db.ps1` / `restore-db.ps1`)**: Created `infra\backups\streamsphere-20261229-205021.sql` (`328,870 bytes`) and restored cleanly (`users: 48`, `content_items: 6`, `renditions: 36`).
- **Playwright E2E (`npm --workspace=apps/web run test:e2e`)**: `5 passed (3.8s)` in Chromium against the live stack (`:3000`, `:4000`, `:8000`).
- **GitHub Actions CI/CD (`gh run list`)**: `StreamSphere CI` (`52550495995`) and `StreamSphere Staging CD` (`52550496003`) passed on `main`.
