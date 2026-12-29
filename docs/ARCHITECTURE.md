# StreamSphere Architecture

## Overview

StreamSphere is a video content, playback entitlement, and subscription management platform structured as a monorepo with three primary services and a shared package:

1. **`apps/web` (Next.js App Router + TypeScript)**: Viewer catalog, playback experience, subscription management, and operator consoles.
2. **`apps/api` (Node.js + Express + TypeScript)**: Core REST API for authentication, RBAC, catalog management, subscriptions, entitlement evaluation, playback session leasing/heartbeats, and audit logging.
3. **`apps/media-python` (Python 3 + FastAPI)**: Media ingestion, transcoding orchestration (`480p`, `720p`, `1080p`), thumbnail extraction, and idempotent job processing.
4. **`packages/shared`**: Shared domain constants, role definitions, and TypeScript contracts.

## Data & Infrastructure Layer (Phase 1)

- **PostgreSQL 16**: Source of truth for identity, RBAC (`roles`, `users`, `devices`), catalog (`categories`, `content_items`, `media_assets`, `renditions`, `thumbnails`), async media pipeline (`processing_jobs` with `idempotency_key`), billing/entitlements (`plans`, `subscriptions`, `entitlements`), playback (`playback_sessions`, `watch_progress`, `playlists`, `playlist_items`), and immutable `audit_logs` (enforced via database trigger).
- **Redis 7**: Low-latency cache, active stream concurrency tracking, and rate-limiting state.
- **MinIO**: S3-compatible local object storage for raw uploads, HLS/DASH manifests, renditions, and thumbnails.
- **Mailpit**: Local SMTP sink and web UI for transactional email testing.
