from uuid import UUID
from app.db import get_conn
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    CategoryStat,
    ContentAnalyticsResponse,
    SubscriptionSummary,
    TopContentStat,
)


class ContentNotFoundError(Exception):
    pass


def get_analytics_overview() -> AnalyticsOverviewResponse:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    COUNT(*)::int AS total_views,
                    COALESCE(
                        AVG(
                            CASE
                                WHEN duration_seconds > 0
                                THEN LEAST(1.0, position_seconds::float / duration_seconds::float)
                                WHEN completed THEN 1.0
                                ELSE 0.0
                            END
                        ),
                        0.0
                    )::float AS avg_completion_rate
                FROM watch_progress
                """
            )
            agg = cur.fetchone()

            cur.execute(
                """
                SELECT cat.name, cat.slug, COUNT(wp.id)::int AS views
                FROM categories cat
                LEFT JOIN content_items c ON c.category_id = cat.id
                LEFT JOIN watch_progress wp ON wp.content_id = c.id
                GROUP BY cat.id
                ORDER BY views DESC, cat.name ASC
                LIMIT 5
                """
            )
            top_cats = [CategoryStat(**r) for r in cur.fetchall()]

            cur.execute(
                """
                SELECT
                    c.id AS content_id,
                    c.title,
                    c.slug,
                    COUNT(wp.id)::int AS views,
                    COALESCE(
                        AVG(
                            CASE
                                WHEN wp.duration_seconds > 0
                                THEN LEAST(1.0, wp.position_seconds::float / wp.duration_seconds::float)
                                WHEN wp.completed THEN 1.0
                                ELSE 0.0
                            END
                        ),
                        0.0
                    )::float AS completion_rate
                FROM content_items c
                LEFT JOIN watch_progress wp ON wp.content_id = c.id
                GROUP BY c.id
                ORDER BY views DESC, c.created_at DESC
                LIMIT 5
                """
            )
            top_content = [
                TopContentStat(
                    content_id=r["content_id"],
                    title=r["title"],
                    slug=r["slug"],
                    views=r["views"],
                    completion_rate=round(r["completion_rate"], 4),
                )
                for r in cur.fetchall()
            ]

            cur.execute(
                """
                SELECT status, COUNT(*)::int AS cnt
                FROM subscriptions
                GROUP BY status
                """
            )
            sub_counts = {r["status"]: r["cnt"] for r in cur.fetchall()}

    return AnalyticsOverviewResponse(
        total_views=agg["total_views"],
        avg_completion_rate=round(agg["avg_completion_rate"], 4),
        top_categories=top_cats,
        top_content_items=top_content,
        subscriptions=SubscriptionSummary(
            active=sub_counts.get("active", 0),
            expired=sub_counts.get("expired", 0),
            canceled=sub_counts.get("canceled", 0),
            past_due=sub_counts.get("past_due", 0),
        ),
    )


def get_content_analytics(content_id: UUID) -> ContentAnalyticsResponse:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, title, slug FROM content_items WHERE id = %s",
                (str(content_id),),
            )
            content = cur.fetchone()
            if not content:
                raise ContentNotFoundError(f"Content {content_id} not found")

            cur.execute(
                """
                SELECT
                    COUNT(DISTINCT user_id)::int AS unique_viewers,
                    COALESCE(
                        AVG(
                            CASE
                                WHEN duration_seconds > 0
                                THEN LEAST(1.0, position_seconds::float / duration_seconds::float)
                                WHEN completed THEN 1.0
                                ELSE 0.0
                            END
                        ),
                        0.0
                    )::float AS completion_rate,
                    COALESCE(AVG(position_seconds), 0.0)::float AS avg_watch_position_seconds
                FROM watch_progress
                WHERE content_id = %s
                """,
                (str(content_id),),
            )
            stats = cur.fetchone()

    return ContentAnalyticsResponse(
        content_id=content["id"],
        title=content["title"],
        slug=content["slug"],
        unique_viewers=stats["unique_viewers"],
        completion_rate=round(stats["completion_rate"], 4),
        avg_watch_position_seconds=round(stats["avg_watch_position_seconds"], 2),
    )
