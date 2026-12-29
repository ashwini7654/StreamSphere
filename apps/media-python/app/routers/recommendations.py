from uuid import UUID
from fastapi import APIRouter, Query
from app.schemas.recommendations import RecommendationsResponse
from app.services.recommendations_service import get_recommendations_for_user

router = APIRouter(prefix="/api/v1/recommendations", tags=["Recommendations"])


@router.get("/{user_id}", response_model=RecommendationsResponse)
def get_recommendations(
    user_id: UUID,
    limit: int = Query(default=10, ge=1, le=50),
    include_completed: bool = Query(default=False),
) -> RecommendationsResponse:
    return get_recommendations_for_user(
        user_id,
        limit=limit,
        include_completed=include_completed,
    )
