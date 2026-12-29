# Changelog

All notable changes to StreamSphere will be documented in this file.

## [0.1.0] - 2026-12-29 (Phase 1: Foundation, Infra & PostgreSQL Schema)

### Added
- Monorepo layout (`apps/web`, `apps/api`, `apps/media-python`, `packages/shared`, `infra`, `docs`).
- Repository governance files (`.gitignore`, `.env.example`, `.github/pull_request_template.md`, `README.md`, `docs/ARCHITECTURE.md`).
- Docker Compose local infrastructure (`infra/docker-compose.yml` & root `docker-compose.yml`) with PostgreSQL 16, Redis 7, MinIO, Mailpit, and `app` profile placeholders for `web`, `api`, and `media-python`.
- PostgreSQL raw SQL migrations (`001_init_schema.sql`, `002_indexes_and_triggers.sql`) including append-only `audit_logs` immutability trigger.
- Idempotent Node.js migration runner (`apps/api/db/migrate.mjs`) and synthetic seed script (`apps/api/db/seed.mjs`).
