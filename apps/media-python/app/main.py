from fastapi import FastAPI

app = FastAPI(title="StreamSphere Media Service", version="0.1.0")


@app.get("/health")
def health_check() -> dict[str, str]:
    """Basic liveness endpoint for the Python media processing service."""
    return {"status": "ok", "service": "streamsphere-media-python", "version": "0.1.0"}
