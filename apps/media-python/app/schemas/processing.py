from datetime import datetime
from typing import Any
from uuid import UUID
from pydantic import BaseModel, Field


class MediaValidateRequest(BaseModel):
    mime_type: str = Field(..., min_length=3, max_length=100)
    file_size_bytes: int = Field(..., gt=0)
    storage_key: str = Field(..., min_length=1, max_length=500)
    checksum_sha256: str = Field(..., min_length=8, max_length=128)
    container_header_hex: str | None = None


class MediaValidateResponse(BaseModel):
    valid: bool
    mime_type: str
    container_format: str
    file_size_bytes: int


class ProcessingJobSubmitRequest(BaseModel):
    asset_id: UUID
    idempotency_key: str = Field(..., min_length=4, max_length=200)
    job_type: str = Field(default="transcode_hls", min_length=1, max_length=100)
    mime_type: str = Field(default="video/mp4", min_length=3, max_length=100)
    file_size_bytes: int = Field(..., gt=0)
    storage_key: str = Field(..., min_length=1, max_length=500)
    checksum_sha256: str = Field(..., min_length=8, max_length=128)
    container_header_hex: str | None = None
    max_attempts: int = Field(default=3, ge=1, le=10)
    execute_immediately: bool = Field(default=True)
    simulate_failure: bool = Field(default=False)


class ProcessingJobResponse(BaseModel):
    id: UUID
    asset_id: UUID
    job_type: str
    status: str
    idempotency_key: str
    attempt_count: int
    max_attempts: int
    last_error: str | None = None
    payload_json: dict[str, Any] = Field(default_factory=dict)
    started_at: datetime | None = None
    completed_at: datetime | None = None
    skipped: bool = False
    transcode_mode: str | None = None
