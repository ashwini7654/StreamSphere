from datetime import datetime, timezone
from uuid import UUID
from app.db import get_conn
from app.schemas.recommendations import RecommendationsResponse, RecommendedItem


def get_recommendations_for_user(
    user_id: UUID,
    *,
    limit: int = 10,
    include_completed: bool = False,
) -> RecommendationsResponse:
    with get_conn() as conn:
        with conn.cursor() as cur:
            # 1. Fetch user's watch progress
            cur.execute(
                """
                SELECT wp.content_id, wp.position_seconds, wp.duration_seconds,
                       wp.completed, c.category_id
                FROM watch_progress wp
                JOIN content_items c ON c.id = wp.content_id
                WHERE wp.user_id = %s
                """,
                (str(user_id),),
            )
            watch_rows = cur.fetchall()

            # 2. Fetch user's playlist items
            cur.execute(
                """
                SELECT pi.content_id, c.category_id
                FROM playlist_items pi
                JOIN playlists p ON p.id = pi.playlist_id
                JOIN content_items c ON c.id = pi.content_id
                WHERE p.user_id = %s
                """,
                (str(user_id),),
            )
            playlist_rows = cur.fetchall()

            # 3. Fetch published catalog items + global view counts for popularity/cold-start
            cur.execute(
                """
                SELECT c.id, c.title, c.slug, c.category_id, c.created_at,
                       cat.slug AS category_slug, cat.name AS category_name,
                       COUNT(wp.id)::int AS global_views
                FROM content_items c
                JOIN categories cat ON cat.id = c.category_id
                LEFT JOIN watch_progress wp ON wp.content_id = c.id
                WHERE c.status = 'published'
                GROUP BY c.id, cat.slug, cat.name
                ORDER BY global_views DESC, c.created_at DESC, c.slug ASC
                """
            )
            catalog = cur.fetchall()

    now = datetime.now(timezone.utc)
    has_history = bool(watch_rows or playlist_rows)

    if not has_history:
        items = []
        for idx, row in enumerate(catalog[:limit]):
            popularity = float(row["global_views"])
            score = round(1.0 + popularity * 0.1 - idx * 0.01, 4)
            items.append(
                RecommendedItem(
                    content_id=row["id"],
                    title=row["title"],
                    slug=row["slug"],
                    category_slug=row["category_slug"],
                    score=score,
                    reason=f"Popular in {row['category_name']}",
                )
            )
        return RecommendationsResponse(
            user_id=user_id,
            strategy="cold_start_trending",
            generated_at=now,
            items=items,
        )

    # Compute category affinity from watch history & playlists
    category_affinity: dict[UUID, float] = {}
    completed_ids: set[UUID] = set()
    in_progress_ids: set[UUID] = set()

    for w in watch_rows:
        cat_id = w["category_id"]
        dur = w["duration_seconds"] or 0
        ratio = min(1.0, (w["position_seconds"] / dur)) if dur > 0 else 0.5
        weight = 1.0 + ratio
        category_affinity[cat_id] = category_affinity.get(cat_id, 0.0) + weight
        if w["completed"]:
            completed_ids.add(w["content_id"])
        else:
            in_progress_ids.add(w["content_id"])

    for p in playlist_rows:
        cat_id = p["category_id"]
        category_affinity[cat_id] = category_affinity.get(cat_id, 0.0) + 0.8

    scored: list[RecommendedItem] = []
    for row in catalog:
        cid = row["id"]
        if not include_completed and cid in completed_ids:
            continue

        cat_score = category_affinity.get(row["category_id"], 0.0)
        age_days = max(0.0, (now - row["created_at"]).total_seconds() / 86400.0)
        freshness_boost = round(1.0 / (1.0 + age_days * 0.05), 4)
        popularity_boost = float(row["global_views"]) * 0.05
        resume_boost = 0.5 if cid in in_progress_ids else 0.0

        total_score = round(cat_score * 2.0 + freshness_boost + popularity_boost + resume_boost, 4)

        if cid in in_progress_ids:
            reason = f"Continue watching in {row['category_name']}"
        elif cat_score > 0:
            reason = f"Matches your interest in {row['category_name']}"
        else:
            reason = f"Fresh release in {row['category_name']}"

        scored.append(
            RecommendedItem(
                content_id=cid,
                title=row["title"],
                slug=row["slug"],
                category_slug=row["category_slug"],
                score=total_score,
                reason=reason,
            )
        )

    scored.sort(key=lambda item: (-item.score, item.slug))
    return RecommendationsResponse(
        user_id=user_id,
        strategy="personalized_content_affinity",
        generated_at=now,
        items=scored[:limit],
    )
