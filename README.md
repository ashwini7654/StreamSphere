# StreamSphere

**StreamSphere** is a Video Content, Playback Entitlements & Subscription Platform built as a polyglot monorepo.

## Monorepo Structure

```text
├── apps/
│   ├── web/            # Next.js App Router + TypeScript frontend
│   ├── api/            # Node.js + Express + TypeScript core API & DB migrations
│   └── media-python/   # Python 3 + FastAPI media processing worker/service
├── packages/
│   └── shared/         # Shared TypeScript types, roles, and constants
├── infra/              # Dockerfiles, init scripts, and docker-compose.yml
├── docs/               # Architecture and changelog documentation
└── .github/            # PR templates and CI workflows
```

## Prerequisites (Windows / PowerShell / Git Bash)

- **Node.js** >= 20 LTS (`v22.x` recommended) & `npm`
- **Python** >= 3.11 (for `apps/media-python`)
- **Docker Desktop** (with Compose v2)
- **Git**

## Phase 1 Local Setup

### 1. Environment Variables
Copy `.env.example` to `.env` in the repository root:

```powershell
Copy-Item .env.example .env
```

### 2. Start Local Infrastructure
Start PostgreSQL 16, Redis 7, MinIO, and Mailpit:

```powershell
docker compose -f infra/docker-compose.yml up -d postgres redis minio mailpit
```

Verify configuration or container health:

```powershell
docker compose -f infra/docker-compose.yml config
docker compose -f infra/docker-compose.yml ps
```

### 3. Install API Dependencies & Run Migrations / Seed
```powershell
npm --workspace=apps/api install
npm --workspace=apps/api run db:migrate
npm --workspace=apps/api run db:seed
```

Both `db:migrate` and `db:seed` are idempotent and safe to re-run.

### 4. Seeded Synthetic Credentials (Local Dev Only)
The Phase 1 seed creates one synthetic user per role (`viewer`, `content_editor`, `media_ops`, `subscription_support`, `administrator`):

- `viewer@streamsphere.local`
- `editor@streamsphere.local`
- `mediaops@streamsphere.local`
- `support@streamsphere.local`
- `admin@streamsphere.local`

Default password for all synthetic Phase 1 accounts: **`StreamSphereDev!2026`** (bcrypt-hashed in `users.password_hash`).

### 5. Local Service Endpoints
| Service | Endpoint | Notes |
| --- | --- | --- |
| PostgreSQL 16 | `localhost:5432` | DB `streamsphere` |
| Redis 7 | `localhost:6379` | Cache & session/stream state |
| MinIO API | `http://localhost:9000` | S3-compatible object storage |
| MinIO Console | `http://localhost:9001` | Credentials in `.env` |
| Mailpit Web UI | `http://localhost:8025` | SMTP sandbox on port `1025` |
| API Server | `http://localhost:4000` | Health `/health`, Ready `/ready`, OpenAPI `/api/docs` |

## Phase 2 API Development & Testing

### Start the API Server
```powershell
npm --workspace=apps/api run dev
```

### Typecheck & Run Integration Tests (Vitest + Supertest)
```powershell
npm --workspace=apps/api run build
npm --workspace=apps/api run test
```

> **Note (Windows Port 5432)**: If a local Windows PostgreSQL service is already listening on port `5432`, set `POSTGRES_PORT=5433` in `.env` (and update `DATABASE_URL` accordingly) before running `npm --workspace=apps/api run test` or `db:migrate` from the Windows host.

### Key Phase 2 Endpoints (`/api/v1`)
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- **Catalog & Media**: `GET/POST/PATCH/DELETE /content`, `POST /content/:id/assets/presign-upload`, `POST /content/:id/assets/complete`, `GET /processing-jobs`, `POST /processing-jobs/:id/retry`
- **Subscriptions & Webhooks**: `GET /plans`, `GET /subscriptions/me`, `POST /subscriptions/checkout`, `GET /entitlements/me`, `POST /webhooks/payments`
- **Playback & Streaming**: `POST /playback/sessions`, `POST /playback/sessions/:id/heartbeat`, `DELETE /playback/sessions/:id`, `GET /stream/:assetId`
- **Playlists & Watch History**: `GET/POST/PATCH/DELETE /playlists`, `POST/DELETE /playlists/:id/items`, `GET /watch-history`, `PUT /watch-progress/:contentId`

## Phase 3 Python Media & Analytics Service (`apps/media-python`)

### Setup & Run FastAPI Server
```powershell
python -m venv apps/media-python/.venv
apps/media-python/.venv/Scripts/pip.exe install -r apps/media-python/requirements.txt
$env:PYTHONPATH="apps/media-python"
apps/media-python/.venv/Scripts/uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Run Background Media Queue Worker
```powershell
$env:PYTHONPATH="apps/media-python"
apps/media-python/.venv/Scripts/python.exe -m app.worker
```

### Run Tests (`pytest`) & Processing Benchmark
```powershell
$env:PYTHONPATH="apps/media-python"
apps/media-python/.venv/Scripts/python.exe -m pytest apps/media-python/tests -v
apps/media-python/.venv/Scripts/python.exe apps/media-python/benchmarks/benchmark_processing.py
```

### Key Phase 3 Endpoints
- **Health**: `GET /health`, `GET /ready`
- **Media Processing**: `POST /api/v1/processing/validate`, `POST /api/v1/processing/jobs`, `GET /api/v1/processing/jobs/{job_id}`, `POST /api/v1/processing/jobs/{job_id}/retry`
- **Recommendations**: `GET /api/v1/recommendations/{user_id}`
- **Analytics**: `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/content/{content_id}`

## Phase 4 Next.js 15 Frontend (`apps/web`)

### Run Dev Server, Production Build & Tests
```powershell
npm --workspace=apps/web run dev
npm --workspace=apps/web run build
npm --workspace=apps/web run test
```

### Frontend Routes
- **Public & Viewer**: `/` (Discover), `/browse`, `/content/[slug]`, `/watch/[slug]`, `/playlists`, `/subscriptions`, `/account`, `/login`, `/signup`
- **Role-Gated Consoles**: `/studio` (`content_editor`, `administrator`), `/ops` (`media_ops`, `administrator`), `/admin` (`subscription_support`, `administrator`)

## Phase 5 E2E Testing, CI/CD & API Docs

### Playwright E2E Tests
```powershell
npx --workspace=apps/web playwright install chromium
npm --workspace=apps/web run test:e2e
```

### API Documentation & Postman
- **Swagger UI**: `http://localhost:4000/api/docs`
- **OpenAPI 3.1 Spec**: `docs/openapi.yaml`
- **Postman Collection & Environment**: `docs/StreamSphere.postman_collection.json`, `docs/StreamSphere.postman_environment.json`

### CI/CD Workflows
- `.github/workflows/ci.yml`: Runs `api`, `media-python`, `web`, and `docker-and-security` jobs on `main` pushes and PRs.
- `.github/workflows/cd-staging.yml`: Manual (`workflow_dispatch`) and `main`-gated staging deployment pipeline.

## Phase 6 Production Deployment, Observability & Runbooks (`v1.0.0`)

- **Production Compose & Nginx**: `infra/docker-compose.prod.yml`, `infra/nginx/nginx.conf`, `.env.prod.example` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- **Observability**: Prometheus (`infra/prometheus/prometheus.yml`) scraping `/metrics` on `api` and `media-python`.
- **Backups**: `infra/scripts/backup-db.ps1` / `backup-db.sh` and `restore-db.ps1` / `restore-db.sh`.
- **Incident Runbooks & Diagrams**: [docs/INCIDENT_RUNBOOK.md](docs/INCIDENT_RUNBOOK.md) and Mermaid diagrams in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known Limitations & Sandbox Mocks
- **FFmpeg Fallback**: When `ffmpeg`/`ffprobe` binaries are absent, `apps/media-python` uses a deterministic mock transcoder (`transcode_mode: "deterministic_mock"`) for fast, reproducible local/CI execution.
- **Sandbox Integrations**: Object storage uses local MinIO (`pgsty/minio:latest`), transactional emails use Mailpit SMTP, and payment checkout/webhooks use an HMAC-verified local sandbox.

## Submission Checklist
- [x] Monorepo structure (`apps/web`, `apps/api`, `apps/media-python`, `packages/shared`, `infra`, `docs`)
- [x] PostgreSQL schema, migrations (`001`–`003`), immutable `audit_logs` trigger, and idempotent seed
- [x] Express API with JWT rotation, 5-role RBAC, advisory-locked playback concurrency, and HMAC signed URLs
- [x] FastAPI media pipeline, Redis worker, personalized + cold-start recommendations, and analytics
- [x] Next.js 15 App Router viewer experience and role-gated `/studio`, `/ops`, `/admin` consoles
- [x] Automated tests (`apps/api` Vitest, `apps/media-python` pytest, `apps/web` Vitest/RTL, Playwright E2E)
- [x] GitHub Actions CI/CD, OpenAPI 3.1 + Postman collection, Prometheus metrics, backup/restore scripts, and incident runbooks
