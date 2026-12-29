from uuid import UUID
from fastapi import APIRouter, HTTPException, status
from app.schemas.analytics import AnalyticsOverviewResponse, ContentAnalyticsResponse
from app.services.analytics_service import (
    ContentNotFoundError,
    get_analytics_overview,
    get_content_analytics,
)

router = APIRouter(prefix="/api/v1/analytics", tags=["Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def analytics_overview() -> AnalyticsOverviewResponse:
    return get_analytics_overview()


@router.get("/content/{content_id}", response_model=ContentAnalyticsResponse)
def content_analytics(content_id: UUID) -> ContentAnalyticsResponse:
    try:
        return get_content_analytics(content_id)
    except ContentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CONTENT_NOT_FOUND", "message": str(exc)},
        ) from exc
