# StreamSphere Incident Runbook

This runbook provides structured detection, triage, root cause analysis, mitigation, and prevention procedures for critical StreamSphere production incidents.

---

## 1. Failed Transcoding Job / Dead-Letter Queue

- **Detection**:
  - Prometheus alert: `streamsphere_processing_jobs_total{status="dead_letter"} > 0`
  - `/ops` console shows jobs in `failed` or `dead_letter` state, or Mailpit/SMTP transcode failure alert received.
- **Triage Commands**:
  ```sql
  SELECT id, asset_id, status, attempt_count, max_attempts, last_error, updated_at
  FROM processing_jobs
  WHERE status IN ('failed', 'dead_letter')
  ORDER BY updated_at DESC
  LIMIT 20;
  ```
  ```powershell
  docker compose -f infra/docker-compose.prod.yml logs --tail=100 media-worker
  ```
- **Root Cause**: Corrupted/unsupported media upload, transient MinIO/S3 timeout, or worker OOM during FFmpeg transcoding.
- **Mitigation**:
  1. Verify source object exists in MinIO and passes `POST /api/v1/processing/validate`.
  2. Reset and re-queue via `/ops` UI or `POST /api/v1/processing-jobs/:id/retry` (or `POST /api/v1/processing/jobs/{job_id}/retry`).
- **Prevention**: Enforce strict MIME/magic-byte validation before enqueueing, keep `deploy.resources.limits` on `media-worker`, and monitor `dead_letter` gauge.

---

## 2. Playback Interruption / Expired-Link Replay Attempt

- **Detection**:
  - Spike in `401 PLAYBACK_TOKEN_EXPIRED` or `403 ENTITLEMENT_REQUIRED` on `GET /api/v1/stream/:assetId` or `POST /api/v1/playback/sessions/:id/heartbeat`.
- **Triage Commands**:
  ```sql
  SELECT ps.id, ps.user_id, ps.status, ps.expires_at, s.status AS sub_status, s.current_period_end
  FROM playback_sessions ps
  LEFT JOIN subscriptions s ON s.user_id = ps.user_id
  WHERE ps.user_id = '<USER_UUID>'
  ORDER BY ps.created_at DESC LIMIT 10;
  ```
- **Root Cause**: User's subscription expired/canceled mid-session, playback token TTL elapsed, or user attempted to replay an old signed URL.
- **Mitigation**:
  - Expected security behavior if subscription is inactive: user must renew at `/subscriptions`.
  - If subscription is active and token expired, client re-requests `POST /api/v1/playback/sessions`.
- **Prevention**: Keep `PLAYBACK_URL_TTL_SECONDS` short (180s), always validate live subscription status in DB on every `/stream/:assetId` and `/heartbeat` call.

---

## 3. Entitlement Mismatch

- **Detection**:
  - Customer reports active billing but receives `403 ENTITLEMENT_REQUIRED` on playback.
- **Triage Commands**:
  ```sql
  SELECT * FROM subscriptions WHERE user_id = '<USER_UUID>' ORDER BY created_at DESC;
  SELECT * FROM entitlements WHERE user_id = '<USER_UUID>' ORDER BY created_at DESC;
  SELECT * FROM audit_logs WHERE entity_id = '<USER_UUID>' OR metadata_json::text ILIKE '%<USER_UUID>%' ORDER BY created_at DESC LIMIT 20;
  ```
- **Root Cause**: Missed/failed payment webhook (`payment_webhook_events`), or manual admin adjustment without matching active period.
- **Mitigation**:
  1. Check `payment_webhook_events` for the `event_id`.
  2. Use `/admin` console or `PATCH /api/v1/admin/subscriptions/:id` / `POST /api/v1/admin/users/:userId/entitlements` (automatically writes immutable `audit_logs`).
- **Prevention**: Ensure webhook HMAC secrets match provider config and monitor `payment_webhook_events` processing errors.

---

## 4. High CDN / API Latency

- **Detection**:
  - Elevated response times in Nginx/Pino logs (`x-request-id` trace) or Prometheus scrape latency.
- **Triage Commands**:
  ```powershell
  docker compose -f infra/docker-compose.prod.yml logs --tail=200 api | Select-String "x-request-id"
  docker stats --no-stream
  ```
  ```sql
  SELECT pid, now() - query_start AS duration, state, query
  FROM pg_stat_activity
  WHERE state != 'idle'
  ORDER BY duration DESC;
  ```
- **Root Cause**: Missing index on hot query, Redis connectivity degradation, or `media-worker` starving host CPU/RAM.
- **Mitigation**: Verify Redis health (`/ready`), confirm `media-worker` resource limits are active, and terminate runaway queries if needed.
- **Prevention**: Keep composite indexes from `002_indexes_and_triggers.sql` and CPU/memory limits on `media-python` and `media-worker`.

---

## 5. Media Storage Outage (MinIO / S3)

- **Detection**:
  - `502 S3_PRESIGN_FAILED` on `POST /api/v1/content/:id/assets/presign-upload` or MinIO healthcheck failing.
- **Triage Commands**:
  ```powershell
  docker compose -f infra/docker-compose.prod.yml ps minio
  docker compose -f infra/docker-compose.prod.yml logs --tail=100 minio
  ```
- **Root Cause**: MinIO container crash, disk full on `minio_prod_data`, or invalid `S3_ACCESS_KEY`/`S3_SECRET_KEY`.
- **Mitigation**:
  1. Verify disk space and restart `minio` service.
  2. Confirm `S3Client` 5s timeout prevents API thread exhaustion.
  3. Re-queue any `failed` jobs once storage is healthy.
- **Prevention**: Monitor MinIO volume disk usage and configure S3 lifecycle/backup policies.

---

## Postmortem Template

```markdown
### Incident Postmortem: [Title]
- **Date / Duration**: YYYY-MM-DD (HH:MM – HH:MM UTC)
- **Severity**: SEV-1 / SEV-2 / SEV-3
- **Impact**: [Affected endpoints, user count, failed jobs]
- **Root Cause**: [Underlying technical cause]
- **Timeline**: [Detection -> Triage -> Mitigation -> Resolution]
- **Action Items**: [Owner + preventive fix + due date]
```
