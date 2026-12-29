from uuid import UUID
from fastapi import APIRouter, HTTPException, status
from app.schemas.processing import (
    MediaValidateRequest,
    MediaValidateResponse,
    ProcessingJobResponse,
    ProcessingJobSubmitRequest,
)
from app.services.media_validator import MediaValidationError, validate_media_payload
from app.services.processing_service import (
    InvalidJobStateError,
    JobNotFoundError,
    get_job,
    retry_job,
    submit_job,
)

router = APIRouter(prefix="/api/v1/processing", tags=["Processing"])


@router.post("/validate", response_model=MediaValidateResponse)
def validate_media(req: MediaValidateRequest) -> MediaValidateResponse:
    try:
        container_format = validate_media_payload(
            mime_type=req.mime_type,
            file_size_bytes=req.file_size_bytes,
            storage_key=req.storage_key,
            checksum_sha256=req.checksum_sha256,
            container_header_hex=req.container_header_hex,
        )
        return MediaValidateResponse(
            valid=True,
            mime_type=req.mime_type.strip().lower(),
            container_format=container_format,
            file_size_bytes=req.file_size_bytes,
        )
    except MediaValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": exc.code, "message": exc.message},
        ) from exc


@router.post(
    "/jobs",
    response_model=ProcessingJobResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_processing_job(req: ProcessingJobSubmitRequest) -> ProcessingJobResponse:
    try:
        return submit_job(req)
    except MediaValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": exc.code, "message": exc.message},
        ) from exc


@router.get("/jobs/{job_id}", response_model=ProcessingJobResponse)
def get_processing_job(job_id: UUID) -> ProcessingJobResponse:
    try:
        return get_job(job_id)
    except JobNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "JOB_NOT_FOUND", "message": str(exc)},
        ) from exc


@router.post("/jobs/{job_id}/retry", response_model=ProcessingJobResponse)
def retry_processing_job(job_id: UUID) -> ProcessingJobResponse:
    try:
        return retry_job(job_id)
    except JobNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "JOB_NOT_FOUND", "message": str(exc)},
        ) from exc
    except InvalidJobStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "INVALID_JOB_STATE", "message": str(exc)},
        ) from exc
