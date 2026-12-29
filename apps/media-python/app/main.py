from contextlib import asynccontextmanager
import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from app.config import get_settings
from app.db import check_db_health, close_pool, get_conn, get_pool
from app.redis_client import check_redis_health, close_redis
from app.routers import analytics, processing, recommendations

settings = get_settings()
logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("streamsphere.media")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        get_pool()
    except Exception as exc:
        logger.warning("Database pool init deferred: %s", exc)
    yield
    close_redis()
    close_pool()


app = FastAPI(
    title="StreamSphere Media & Analytics Service",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


_total_requests = 0


@app.middleware("http")
async def request_id_and_logging_middleware(request: Request, call_next):
    global _total_requests
    _total_requests += 1
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    request.state.request_id = request_id
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["x-request-id"] = request_id
    logger.info(
        "%s %s status=%s duration_ms=%s request_id=%s",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
        request_id,
    )
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    logger.exception("Unhandled error request_id=%s: %s", request_id, exc)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred",
                "requestId": request_id,
            }
        },
    )


@app.get("/health")
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "streamsphere-media-python",
        "version": "0.3.0",
    }


@app.get("/ready")
def readiness_check() -> JSONResponse:
    db_ok = check_db_health()
    redis_ok = check_redis_health()
    ready = db_ok and redis_ok
    return JSONResponse(
        status_code=200 if ready else 503,
        content={
            "status": "ready" if ready else "degraded",
            "checks": {
                "postgres": "up" if db_ok else "down",
                "redis": "up" if redis_ok else "down",
            },
        },
    )


@app.get("/metrics", response_class=PlainTextResponse)
def prometheus_metrics() -> str:
    job_lines: list[str] = []
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT status, COUNT(*)::int AS cnt FROM processing_jobs GROUP BY status")
                for row in cur.fetchall():
                    job_lines.append(
                        f'streamsphere_media_jobs_total{{status="{row["status"]}"}} {row["cnt"]}'
                    )
    except Exception:
        pass

    lines = [
        "# HELP streamsphere_media_http_requests_total Total HTTP requests handled",
        "# TYPE streamsphere_media_http_requests_total counter",
        f"streamsphere_media_http_requests_total {_total_requests}",
        "# HELP streamsphere_media_jobs_total Processing jobs by status",
        "# TYPE streamsphere_media_jobs_total gauge",
        *job_lines,
    ]
    return "\n".join(lines) + "\n"


app.include_router(processing.router)
app.include_router(recommendations.router)
app.include_router(analytics.router)
