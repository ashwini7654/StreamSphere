# Changelog

All notable changes to StreamSphere will be documented in this file.

## [1.0.0] - 2026-12-29 (Phase 6: Production Deployment, Observability, Backups & Incident Runbooks)

### Added
- Production-like Docker Compose stack (`infra/docker-compose.prod.yml`) with Nginx reverse proxy (`infra/nginx/nginx.conf`), internal-only `postgres` & `redis` network isolation, CPU/memory limits on `media-python` and `media-worker`, and `.env.prod.example`.
- Prometheus observability (`infra/prometheus/prometheus.yml`) and `GET /metrics` endpoints on both Express API (`:4000`) and FastAPI (`:8000`).
- PostgreSQL backup & restore automation (`infra/scripts/backup-db.{ps1,sh}`, `restore-db.{ps1,sh}`) and `docs/DEPLOYMENT.md`.
- Incident response runbooks & postmortem template (`docs/INCIDENT_RUNBOOK.md`) covering dead-letter queues, expired-link replay attempts, entitlement mismatches, high latency, and MinIO outages.
- Mermaid System Architecture, ER, and Playback Sequence diagrams in `docs/ARCHITECTURE.md` and finalized `v1.0.0` submission README.

## [0.5.0] - 2026-12-29 (Phase 5: Comprehensive Testing, CI/CD & Finalized Docs)

### Added
- Backend edge-case & security Vitest suite (`apps/api/tests/edge-cases.test.ts`) covering tampered/expired HMAC tokens, parallel concurrency race conditions, expired subscriber replay prevention, idempotency deduplication, upload validation, progress sync, and RBAC.
- Playwright E2E suite (`apps/web/playwright.config.ts`, `apps/web/e2e/journeys.spec.ts`, `test:e2e` script) covering discovery, auth, playlists, playback entitlement errors, and role-gated console checks.
- GitHub Actions CI/CD workflows (`.github/workflows/ci.yml` for `api`, `media-python`, `web`, and `docker-and-security`; `.github/workflows/cd-staging.yml` for staging deployment).
- Finalized OpenAPI 3.1 specification (`docs/openapi.yaml`) and Postman Collection + Local Environment (`docs/StreamSphere.postman_collection.json`, `docs/StreamSphere.postman_environment.json`).

## [0.4.0] - 2026-12-29 (Phase 4: Next.js 15 App Router Frontend)

### Added
- Next.js 15 App Router + TypeScript + Tailwind CSS frontend (`apps/web/`) with React Query, `react-hook-form` + `zod` validation, and `lucide-react`.
- Typed API client (`src/lib/api.ts`) with automatic `x-request-id` correlation and single-flight refresh token rotation, plus `AuthProvider` (`src/lib/auth-context.tsx`).
- Public viewer pages: `/` (Discovery Home with recommendations & category shelves), `/browse` (search, category chips, sort, pagination), `/content/[slug]` (detail, playlists, playback session start with `401`/`403`/`409` handling), `/watch/[slug]` (HTML5 video player with periodic heartbeats & cleanup), `/playlists`, `/subscriptions`, `/account`, `/login`, `/signup`.
- Role-gated operator consoles: `/studio` (`content_editor` / `administrator`), `/ops` (`media_ops` / `administrator`), `/admin` (`subscription_support` / `administrator`).
- Vitest + React Testing Library test suite (`apps/web/tests/components.test.tsx`).

## [0.3.0] - 2026-12-29 (Phase 3: Python Media Processing, Recommendations & Analytics)

### Added
- Modular FastAPI service (`apps/media-python/app/`) with `config.py`, `db.py` (`psycopg_pool`), `redis_client.py`, lifespan hooks, CORS, `x-request-id` middleware, `/health`, and `/ready`.
- Media validation (`video/mp4`, `video/webm`, `video/quicktime`, file size bounds, container magic-byte checks) and transcoding/thumbnailing service with `ffprobe`/`ffmpeg` support and deterministic mock fallback.
- Idempotent processing job orchestration (`POST /api/v1/processing/jobs`, `GET /api/v1/processing/jobs/{job_id}`, `POST /api/v1/processing/jobs/{job_id}/retry`) with `attempt_count`, `dead_letter` transition, and Redis queue worker (`app/worker.py`).
- Recommendations engine (`GET /api/v1/recommendations/{user_id}`) with category affinity, completion weighting, freshness boost, and `cold_start_trending` fallback.
- Viewing analytics endpoints (`GET /api/v1/analytics/overview`, `GET /api/v1/analytics/content/{content_id}`).
- `pytest` + `HTTPX` integration tests (`apps/media-python/tests/test_api.py`) and processing benchmark (`apps/media-python/benchmarks/benchmark_processing.py`, documented in `docs/phase3-processing-benchmark.md`).

## [0.2.0] - 2026-12-29 (Phase 2: Core Backend APIs, Security & Playback Engine)

### Added
- Express API modular architecture (`src/config`, `src/middleware`, `src/modules/*`, `src/integrations/*`).
- Cross-cutting middleware: `x-request-id` correlation, structured `pino` JSON logging with redaction, `zod` validation, centralized `{ error: { code, message, requestId, details? } }` handler, `/health`, `/ready`, graceful shutdown, and OpenAPI 3.1 spec at `/api/docs` & `docs/openapi.yaml`.
- Authentication & RBAC (`/api/v1/auth/*`): `viewer` registration, bcrypt hashing, JWT access tokens, rotating refresh tokens with reuse detection (`refresh_tokens` table in `003_phase2_auth_and_webhooks.sql`), and 5-role server-side RBAC.
- Core domain APIs (`/api/v1/...`): catalog (`GET/POST/PATCH/DELETE /content`), MinIO/S3 presigned uploads & idempotent `processing_jobs` enqueue, `media_ops` job listing & retry, plans/subscriptions/entitlements & admin support endpoints, playlists & watch history/progress.
- External sandbox integrations: MinIO S3 presigner, Mailpit SMTP `nodemailer` adapter with fallback logging, HMAC-SHA256 signed playback URLs, and HMAC-verified/deduplicated payment webhook (`POST /api/v1/webhooks/payments`).
- Transactional Playback Session & Concurrent Device Engine (`/api/v1/playback/sessions`, heartbeat, revoke, and `GET /api/v1/stream/:assetId`) with advisory locking and live subscription re-validation.
- Vitest + Supertest integration test suite (`apps/api/tests/api.test.ts`).

## [0.1.0] - 2026-12-29 (Phase 1: Foundation, Infra & PostgreSQL Schema)

### Added
- Monorepo layout (`apps/web`, `apps/api`, `apps/media-python`, `packages/shared`, `infra`, `docs`).
- Repository governance files (`.gitignore`, `.env.example`, `.github/pull_request_template.md`, `README.md`, `docs/ARCHITECTURE.md`).
- Docker Compose local infrastructure (`infra/docker-compose.yml` & root `docker-compose.yml`) with PostgreSQL 16, Redis 7, MinIO, Mailpit, and `app` profile placeholders for `web`, `api`, and `media-python`.
- PostgreSQL raw SQL migrations (`001_init_schema.sql`, `002_indexes_and_triggers.sql`) including append-only `audit_logs` immutability trigger.
- Idempotent Node.js migration runner (`apps/api/db/migrate.mjs`) and synthetic seed script (`apps/api/db/seed.mjs`).
