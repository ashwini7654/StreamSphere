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
