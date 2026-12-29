# StreamSphere Architecture

## 1. System Architecture

```mermaid
flowchart LR
    Browser["Browser (Next.js Client)"] --> Proxy["Nginx Reverse Proxy (:80/:443)"]
    Proxy -->|"/"| Web["Next.js 15 App Router (:3000)"]
    Proxy -->|"/api/*"| API["Express TypeScript API (:4000)"]
    Proxy -->|"/media-api/*"| MediaPy["FastAPI Media & Analytics (:8000)"]

    API --> Postgres[("PostgreSQL 16 (internal)")]
    API --> Redis[("Redis 7 (internal)")]
    API --> MinIO[("MinIO S3 Storage (:9000)")]
    API --> Mailpit["Mailpit SMTP (:1025)"]

    MediaPy --> Postgres
    MediaPy --> Redis
    Worker["Python Media Worker"] --> Redis
    Worker --> Postgres
    Worker --> MinIO

    Prometheus["Prometheus (:9090)"] -->|"/metrics"| API
    Prometheus -->|"/metrics"| MediaPy
```

## 2. Database Entity-Relationship Diagram

```mermaid
erDiagram
    roles ||--o{ users : "assigned_to"
    users ||--o{ devices : "owns"
    users ||--o{ refresh_tokens : "holds"
    users ||--o{ subscriptions : "subscribes"
    plans ||--o{ subscriptions : "defines"
    users ||--o{ entitlements : "granted"
    categories ||--o{ content_items : "categorizes"
    users ||--o{ content_items : "creates"
    content_items ||--o{ media_assets : "has"
    media_assets ||--o{ renditions : "transcoded_to"
    content_items ||--o{ thumbnails : "has"
    media_assets ||--o{ processing_jobs : "queued_in"
    users ||--o{ playback_sessions : "starts"
    media_assets ||--o{ playback_sessions : "streamed_via"
    devices ||--o{ playback_sessions : "bound_to"
    users ||--o{ watch_progress : "tracks"
    content_items ||--o{ watch_progress : "tracked_for"
    users ||--o{ playlists : "owns"
    playlists ||--o{ playlist_items : "contains"
    content_items ||--o{ playlist_items : "listed_in"
    users ||--o{ audit_logs : "actor"
```

## 3. Playback Authorization & Heartbeat Sequence

```mermaid
sequenceDiagram
    participant Client as Next.js Player
    participant API as Express API
    participant DB as PostgreSQL (with Advisory Lock)
    participant Stream as /api/v1/stream/:assetId

    Client->>API: POST /api/v1/playback/sessions {assetId, deviceFingerprint}
    API->>DB: BEGIN + pg_advisory_xact_lock(hashtext(userId))
    API->>DB: SELECT active subscription FOR UPDATE / entitlement
    alt No active subscription or entitlement
        API-->>Client: 403 ENTITLEMENT_REQUIRED
    else Active streams >= max_concurrent_streams
        API-->>Client: 409 MAX_CONCURRENT_STREAMS_REACHED
    else Authorized
        API->>DB: Upsert device + INSERT playback_sessions + COMMIT
        API-->>Client: 201 {sessionId, playbackUrl (HMAC-SHA256, short exp)}
        Client->>Stream: GET /api/v1/stream/:assetId?token=...
        Stream->>DB: Verify HMAC + session active + LIVE subscription
        Stream-->>Client: 200 HLS Master Manifest (#EXTM3U)
        loop Every 15s
            Client->>API: POST /api/v1/playback/sessions/:id/heartbeat
            API->>DB: Re-verify live subscription + update last_heartbeat_at & watch_progress
        end
    end
```
