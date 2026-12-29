import json
import logging
from uuid import UUID
from app.config import get_settings
from app.db import get_conn
from app.redis_client import get_redis
from app.schemas.processing import ProcessingJobResponse, ProcessingJobSubmitRequest
from app.services.media_validator import MediaValidationError, validate_media_payload
from app.services.transcoder import extract_and_transcode

logger = logging.getLogger("streamsphere.media.processing")


class JobNotFoundError(Exception):
    pass


class InvalidJobStateError(Exception):
    pass


def _to_response(row: dict, *, skipped: bool = False, transcode_mode: str | None = None) -> ProcessingJobResponse:
    return ProcessingJobResponse(
        id=row["id"],
        asset_id=row["asset_id"],
        job_type=row["job_type"],
        status=row["status"],
        idempotency_key=row["idempotency_key"],
        attempt_count=row["attempt_count"],
        max_attempts=row["max_attempts"],
        last_error=row["last_error"],
        payload_json=row["payload_json"] or {},
        started_at=row["started_at"],
        completed_at=row["completed_at"],
        skipped=skipped,
        transcode_mode=transcode_mode,
    )


def submit_job(req: ProcessingJobSubmitRequest) -> ProcessingJobResponse:
    """Create or fetch an idempotent processing job, optionally executing it immediately."""
    validate_media_payload(
        mime_type=req.mime_type,
        file_size_bytes=req.file_size_bytes,
        storage_key=req.storage_key,
        checksum_sha256=req.checksum_sha256,
        container_header_hex=req.container_header_hex,
    )

    payload = {
        "storage_key": req.storage_key,
        "mime_type": req.mime_type,
        "file_size_bytes": req.file_size_bytes,
        "checksum_sha256": req.checksum_sha256,
        "simulate_failure": req.simulate_failure,
    }

    with get_conn() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM processing_jobs WHERE idempotency_key = %s",
                    (req.idempotency_key,),
                )
                existing = cur.fetchone()
                if existing:
                    if existing["status"] == "completed":
                        return _to_response(existing, skipped=True)
                    job_id = existing["id"]
                else:
                    cur.execute(
                        """
                        INSERT INTO processing_jobs (
                            asset_id, job_type, status, idempotency_key,
                            max_attempts, payload_json
                        )
                        VALUES (%s, %s, 'queued', %s, %s, %s::jsonb)
                        ON CONFLICT (idempotency_key) DO NOTHING
                        RETURNING *
                        """,
                        (
                            str(req.asset_id),
                            req.job_type,
                            req.idempotency_key,
                            req.max_attempts,
                            json.dumps(payload),
                        ),
                    )
                    inserted = cur.fetchone()
                    if inserted is None:
                        cur.execute(
                            "SELECT * FROM processing_jobs WHERE idempotency_key = %s",
                            (req.idempotency_key,),
                        )
                        inserted = cur.fetchone()
                    job_id = inserted["id"]

    if req.execute_immediately:
        return execute_job(job_id)

    try:
        settings = get_settings()
        get_redis().rpush(settings.media_queue_key, json.dumps({"id": str(job_id)}))
    except Exception as exc:
        logger.warning("Failed to push job %s to Redis queue: %s", job_id, exc)

    return get_job(job_id)


def get_job(job_id: UUID) -> ProcessingJobResponse:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM processing_jobs WHERE id = %s", (str(job_id),))
            row = cur.fetchone()
            if not row:
                raise JobNotFoundError(f"Processing job {job_id} not found")
            return _to_response(row)


def execute_job(job_id: UUID) -> ProcessingJobResponse:
    """Idempotently execute a processing job with attempt tracking and dead-letter handling."""
    with get_conn() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT pj.*, ma.content_id, ma.storage_key AS asset_storage_key,
                           ma.mime_type AS asset_mime_type, ma.file_size_bytes AS asset_size,
                           ma.checksum_sha256 AS asset_checksum
                    FROM processing_jobs pj
                    JOIN media_assets ma ON ma.id = pj.asset_id
                    WHERE pj.id = %s
                    FOR UPDATE OF pj
                    """,
                    (str(job_id),),
                )
                job = cur.fetchone()
                if not job:
                    raise JobNotFoundError(f"Processing job {job_id} not found")

                if job["status"] == "completed":
                    return _to_response(job, skipped=True)

                if job["status"] == "dead_letter":
                    return _to_response(job, skipped=True)

                next_attempt = job["attempt_count"] + 1
                cur.execute(
                    """
                    UPDATE processing_jobs
                    SET status = 'running',
                        attempt_count = %s,
                        started_at = COALESCE(started_at, NOW()),
                        updated_at = NOW()
                    WHERE id = %s
                    """,
                    (next_attempt, str(job_id)),
                )

                payload = job["payload_json"] or {}
                try:
                    if payload.get("simulate_failure"):
                        raise RuntimeError("Simulated transcoding failure")

                    storage_key = payload.get("storage_key") or job["asset_storage_key"]
                    mime_type = payload.get("mime_type") or job["asset_mime_type"]
                    file_size = int(payload.get("file_size_bytes") or job["asset_size"])
                    checksum = payload.get("checksum_sha256") or job["asset_checksum"]

                    validate_media_payload(
                        mime_type=mime_type,
                        file_size_bytes=file_size,
                        storage_key=storage_key,
                        checksum_sha256=checksum,
                    )

                    output = extract_and_transcode(
                        storage_key=storage_key,
                        checksum_sha256=checksum,
                        file_size_bytes=file_size,
                    )

                    for r in output.renditions:
                        cur.execute(
                            """
                            INSERT INTO renditions (
                                asset_id, profile, codec, bitrate_kbps, manifest_key, status
                            )
                            VALUES (%s, %s, %s, %s, %s, 'ready')
                            ON CONFLICT (asset_id, profile) DO NOTHING
                            """,
                            (
                                str(job["asset_id"]),
                                r.profile,
                                r.codec,
                                r.bitrate_kbps,
                                r.manifest_key,
                            ),
                        )

                    cur.execute(
                        "SELECT 1 FROM thumbnails WHERE content_id = %s AND is_primary = TRUE",
                        (str(job["content_id"]),),
                    )
                    if cur.fetchone() is None:
                        cur.execute(
                            """
                            INSERT INTO thumbnails (content_id, storage_key, width, height, is_primary)
                            VALUES (%s, %s, %s, %s, TRUE)
                            """,
                            (
                                str(job["content_id"]),
                                output.thumbnail_key,
                                output.thumbnail_width,
                                output.thumbnail_height,
                            ),
                        )

                    cur.execute(
                        "UPDATE media_assets SET status = 'ready', updated_at = NOW() WHERE id = %s",
                        (str(job["asset_id"]),),
                    )

                    enriched_payload = {
                        **payload,
                        "transcode_mode": output.mode,
                        "duration_seconds": output.duration_seconds,
                        "resolution": f"{output.width}x{output.height}",
                    }

                    cur.execute(
                        """
                        UPDATE processing_jobs
                        SET status = 'completed',
                            last_error = NULL,
                            payload_json = %s::jsonb,
                            completed_at = NOW(),
                            updated_at = NOW()
                        WHERE id = %s
                        RETURNING *
                        """,
                        (json.dumps(enriched_payload), str(job_id)),
                    )
                    completed = cur.fetchone()
                    return _to_response(completed, skipped=False, transcode_mode=output.mode)

                except (MediaValidationError, Exception) as exc:
                    err_msg = getattr(exc, "message", str(exc))
                    next_status = (
                        "dead_letter" if next_attempt >= job["max_attempts"] else "failed"
                    )
                    cur.execute(
                        """
                        UPDATE processing_jobs
                        SET status = %s,
                            last_error = %s,
                            updated_at = NOW()
                        WHERE id = %s
                        RETURNING *
                        """,
                        (next_status, err_msg[:500], str(job_id)),
                    )
                    failed_row = cur.fetchone()
                    return _to_response(failed_row)


def retry_job(job_id: UUID) -> ProcessingJobResponse:
    with get_conn() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM processing_jobs WHERE id = %s FOR UPDATE",
                    (str(job_id),),
                )
                job = cur.fetchone()
                if not job:
                    raise JobNotFoundError(f"Processing job {job_id} not found")
                if job["status"] not in ("failed", "dead_letter"):
                    raise InvalidJobStateError(
                        f"Job {job_id} in status '{job['status']}' cannot be retried"
                    )
                payload = dict(job["payload_json"] or {})
                payload.pop("simulate_failure", None)
                cur.execute(
                    """
                    UPDATE processing_jobs
                    SET status = 'queued',
                        attempt_count = 0,
                        last_error = NULL,
                        payload_json = %s::jsonb,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (json.dumps(payload), str(job_id)),
                )
                updated = cur.fetchone()
                return _to_response(updated)
