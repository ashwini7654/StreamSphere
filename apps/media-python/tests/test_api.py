import uuid
import pytest
from fastapi.testclient import TestClient
from app.db import get_conn
from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_ready(client: TestClient) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.headers.get("x-request-id")

    ready = client.get("/ready")
    assert ready.status_code == 200
    body = ready.json()
    assert body["status"] == "ready"
    assert body["checks"]["postgres"] == "up"
    assert body["checks"]["redis"] == "up"


def test_media_validation_cases(client: TestClient) -> None:
    # Valid MP4 payload with ftyp box
    ok = client.post(
        "/api/v1/processing/validate",
        json={
            "mime_type": "video/mp4",
            "file_size_bytes": 10_485_760,
            "storage_key": "raw/sample/video.mp4",
            "checksum_sha256": "abcdef1234567890",
            "container_header_hex": "000000206674797069736f6d",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["valid"] is True
    assert ok.json()["container_format"] == "mp4"

    # Unsupported MIME type
    bad_mime = client.post(
        "/api/v1/processing/validate",
        json={
            "mime_type": "application/x-msdownload",
            "file_size_bytes": 1024,
            "storage_key": "raw/sample/malware.exe",
            "checksum_sha256": "abcdef1234567890",
        },
    )
    assert bad_mime.status_code == 400
    assert bad_mime.json()["detail"]["code"] == "UNSUPPORTED_MEDIA_TYPE"

    # Oversized file (> 5 GiB)
    oversized = client.post(
        "/api/v1/processing/validate",
        json={
            "mime_type": "video/mp4",
            "file_size_bytes": 10 * 1024 * 1024 * 1024,
            "storage_key": "raw/sample/huge.mp4",
            "checksum_sha256": "abcdef1234567890",
        },
    )
    assert oversized.status_code == 400
    assert oversized.json()["detail"]["code"] == "FILE_TOO_LARGE"

    # Corrupted MP4 container header
    corrupt = client.post(
        "/api/v1/processing/validate",
        json={
            "mime_type": "video/mp4",
            "file_size_bytes": 2048,
            "storage_key": "raw/sample/corrupt.mp4",
            "checksum_sha256": "abcdef1234567890",
            "container_header_hex": "deadbeef00000000",
        },
    )
    assert corrupt.status_code == 400
    assert corrupt.json()["detail"]["code"] == "CORRUPTED_CONTAINER"

    # Missing required field -> 422
    missing = client.post("/api/v1/processing/validate", json={"mime_type": "video/mp4"})
    assert missing.status_code == 422


def test_idempotent_processing_job_execution(client: TestClient) -> None:
    run_id = uuid.uuid4().hex[:8]
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, storage_key FROM media_assets LIMIT 1")
            asset = cur.fetchone()
            assert asset is not None
            asset_id = str(asset["id"])

    idem_key = f"py-idem-{run_id}"
    payload = {
        "asset_id": asset_id,
        "idempotency_key": idem_key,
        "mime_type": "video/mp4",
        "file_size_bytes": 52_428_800,
        "storage_key": f"raw/py-test-{run_id}/master.mp4",
        "checksum_sha256": f"sha256-{run_id}-abcdef",
    }

    first = client.post("/api/v1/processing/jobs", json=payload)
    assert first.status_code == 201
    j1 = first.json()
    assert j1["status"] == "completed"
    assert j1["attempt_count"] == 1
    assert j1["skipped"] is False

    # Re-submit same idempotency_key -> skipped without incrementing attempt_count
    second = client.post("/api/v1/processing/jobs", json=payload)
    assert second.status_code == 201
    j2 = second.json()
    assert j2["id"] == j1["id"]
    assert j2["status"] == "completed"
    assert j2["attempt_count"] == 1
    assert j2["skipped"] is True

    # Verify renditions count for this asset remains 3 (not duplicated)
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*)::int AS cnt FROM renditions WHERE asset_id = %s",
                (asset_id,),
            )
            assert cur.fetchone()["cnt"] == 3


def test_dead_letter_and_manual_retry(client: TestClient) -> None:
    run_id = uuid.uuid4().hex[:8]
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM media_assets LIMIT 1")
            asset_id = str(cur.fetchone()["id"])

    idem_key = f"py-dlq-{run_id}"
    fail_payload = {
        "asset_id": asset_id,
        "idempotency_key": idem_key,
        "mime_type": "video/mp4",
        "file_size_bytes": 10_000_000,
        "storage_key": f"raw/dlq-{run_id}/master.mp4",
        "checksum_sha256": f"sha256-dlq-{run_id}",
        "max_attempts": 2,
        "simulate_failure": True,
    }

    # Attempt 1 -> failed
    r1 = client.post("/api/v1/processing/jobs", json=fail_payload)
    assert r1.status_code == 201
    assert r1.json()["status"] == "failed"
    assert r1.json()["attempt_count"] == 1
    job_id = r1.json()["id"]

    # Attempt 2 -> dead_letter
    r2 = client.post("/api/v1/processing/jobs", json=fail_payload)
    assert r2.status_code == 201
    assert r2.json()["status"] == "dead_letter"
    assert r2.json()["attempt_count"] == 2

    # Manual retry resets to queued and clears simulate_failure
    retried = client.post(f"/api/v1/processing/jobs/{job_id}/retry")
    assert retried.status_code == 200
    assert retried.json()["status"] == "queued"
    assert retried.json()["attempt_count"] == 0

    # Now submit with simulate_failure=False -> completes cleanly
    recover_payload = {**fail_payload, "simulate_failure": False}
    recovered = client.post("/api/v1/processing/jobs", json=recover_payload)
    assert recovered.status_code == 201
    assert recovered.json()["status"] == "completed"
    assert recovered.json()["attempt_count"] == 1


def test_recommendations_personalized_vs_cold_start(client: TestClient) -> None:
    # Cold-start user with zero watch history
    fresh_user_id = str(uuid.uuid4())
    cold = client.get(f"/api/v1/recommendations/{fresh_user_id}")
    assert cold.status_code == 200
    cold_body = cold.json()
    assert cold_body["strategy"] == "cold_start_trending"
    assert len(cold_body["items"]) > 0

    # User with watch history -> personalized_content_affinity
    with get_conn() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id FROM users WHERE email = 'viewer@streamsphere.local'"
                )
                viewer_id = str(cur.fetchone()["id"])
                cur.execute(
                    "SELECT id, duration_seconds FROM content_items WHERE status = 'published' LIMIT 1"
                )
                content = cur.fetchone()
                cur.execute(
                    """
                    INSERT INTO watch_progress (
                        user_id, content_id, position_seconds, duration_seconds, completed
                    )
                    VALUES (%s, %s, %s, %s, TRUE)
                    ON CONFLICT (user_id, content_id) DO UPDATE
                      SET completed = TRUE, updated_at = NOW()
                    """,
                    (
                        viewer_id,
                        str(content["id"]),
                        content["duration_seconds"],
                        content["duration_seconds"],
                    ),
                )

    pers = client.get(f"/api/v1/recommendations/{viewer_id}")
    assert pers.status_code == 200
    pers_body = pers.json()
    assert pers_body["strategy"] == "personalized_content_affinity"
    assert all(
        item["content_id"] != str(content["id"]) for item in pers_body["items"]
    )


def test_analytics_overview_and_validation(client: TestClient) -> None:
    overview = client.get("/api/v1/analytics/overview")
    assert overview.status_code == 200
    body = overview.json()
    assert body["total_views"] >= 0
    assert "subscriptions" in body
    assert "top_categories" in body

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM content_items LIMIT 1")
            cid = str(cur.fetchone()["id"])

    per_content = client.get(f"/api/v1/analytics/content/{cid}")
    assert per_content.status_code == 200
    assert per_content.json()["content_id"] == cid

    bad_uuid = client.get("/api/v1/analytics/content/not-a-uuid")
    assert bad_uuid.status_code == 422
