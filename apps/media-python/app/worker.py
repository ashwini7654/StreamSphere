import json
import logging
import signal
import sys
from uuid import UUID
import redis as redis_lib
from app.config import get_settings
from app.db import close_pool
from app.redis_client import close_redis, get_redis
from app.services.processing_service import execute_job

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("streamsphere.media.worker")

_running = True


def _handle_signal(signum: int, _frame: object) -> None:
    global _running
    logger.info("Received signal %s; shutting down worker", signum)
    _running = False


def process_one_message(raw_message: str) -> None:
    data = json.loads(raw_message)
    job_id = UUID(data["id"])
    result = execute_job(job_id)
    logger.info(
        "Processed job %s status=%s skipped=%s attempts=%s",
        result.id,
        result.status,
        result.skipped,
        result.attempt_count,
    )


def run_worker() -> None:
    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    settings = get_settings()
    r = get_redis()
    logger.info("Media worker listening on Redis queue '%s'", settings.media_queue_key)

    try:
        while _running:
            try:
                item = r.blpop(settings.media_queue_key, timeout=1)
            except redis_lib.exceptions.TimeoutError:
                continue
            if item is None:
                continue
            _, raw_message = item
            try:
                process_one_message(raw_message)
            except Exception as exc:
                logger.exception("Failed to process queue message: %s", exc)
    finally:
        close_redis()
        close_pool()
        logger.info("Worker stopped cleanly")


if __name__ == "__main__":
    run_worker()
    sys.exit(0)
