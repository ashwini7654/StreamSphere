from uuid import UUID
from pydantic import BaseModel


class CategoryStat(BaseModel):
    name: str
    slug: str
    views: int


class TopContentStat(BaseModel):
    content_id: UUID
    title: str
    slug: str
    views: int
    completion_rate: float


class SubscriptionSummary(BaseModel):
    active: int
    expired: int
    canceled: int
    past_due: int


class AnalyticsOverviewResponse(BaseModel):
    total_views: int
    avg_completion_rate: float
    top_categories: list[CategoryStat]
    top_content_items: list[TopContentStat]
    subscriptions: SubscriptionSummary


class ContentAnalyticsResponse(BaseModel):
    content_id: UUID
    title: str
    slug: str
    unique_viewers: int
    completion_rate: float
    avg_watch_position_seconds: float
