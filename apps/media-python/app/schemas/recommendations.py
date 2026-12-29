from datetime import datetime
from uuid import UUID
from pydantic import BaseModel


class RecommendedItem(BaseModel):
    content_id: UUID
    title: str
    slug: str
    category_slug: str
    score: float
    reason: str


class RecommendationsResponse(BaseModel):
    user_id: UUID
    strategy: str
    generated_at: datetime
    items: list[RecommendedItem]
