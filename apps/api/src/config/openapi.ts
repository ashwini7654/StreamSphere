export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'StreamSphere API',
    version: '0.2.0',
    description:
      'Video Content, Playback Entitlements & Subscription Platform REST API',
  },
  servers: [
    {
      url: 'http://localhost:4000',
      description: 'Express Core API (Local)',
    },
    {
      url: 'http://localhost:8000',
      description: 'FastAPI Media & Analytics Service (Local)',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Liveness probe',
        tags: ['Health'],
        responses: { '200': { description: 'Service is alive' } },
      },
    },
    '/ready': {
      get: {
        summary: 'Readiness probe (PostgreSQL + Redis)',
        tags: ['Health'],
        responses: {
          '200': { description: 'Dependencies are ready' },
          '503': { description: 'One or more dependencies unavailable' },
        },
      },
    },
    '/metrics': {
      get: {
        summary: 'Prometheus text-format metrics',
        tags: ['Observability'],
        responses: { '200': { description: 'Prometheus metrics' } },
      },
    },
    '/api/v1/categories': {
      get: {
        summary: 'List content categories',
        tags: ['Catalog'],
        responses: { '200': { description: 'Categories list' } },
      },
    },
    '/api/v1/auth/register': {
      post: {
        summary: 'Register a new viewer account',
        tags: ['Auth'],
        responses: { '201': { description: 'User registered' } },
      },
    },
    '/api/v1/auth/login': {
      post: {
        summary: 'Login and receive access + rotating refresh token',
        tags: ['Auth'],
        responses: { '200': { description: 'Authenticated' } },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        summary: 'Rotate refresh token',
        tags: ['Auth'],
        responses: { '200': { description: 'Token rotated' } },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        summary: 'Revoke refresh token',
        tags: ['Auth'],
        responses: { '204': { description: 'Logged out' } },
      },
    },
    '/api/v1/auth/me': {
      get: {
        summary: 'Get current authenticated user',
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Current user' } },
      },
    },
    '/api/v1/content': {
      get: {
        summary: 'List paginated content catalog',
        tags: ['Catalog'],
        responses: { '200': { description: 'Paginated content items' } },
      },
      post: {
        summary: 'Create content item (content_editor / administrator)',
        tags: ['Catalog'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/v1/content/{slugOrId}': {
      get: {
        summary: 'Get content item by slug or UUID',
        tags: ['Catalog'],
        responses: { '200': { description: 'Content item' } },
      },
    },
    '/api/v1/content/{id}': {
      patch: {
        summary: 'Update content item',
        tags: ['Catalog'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        summary: 'Delete content item',
        tags: ['Catalog'],
        security: [{ bearerAuth: [] }],
        responses: { '204': { description: 'Deleted' } },
      },
    },
    '/api/v1/content/{id}/assets/presign-upload': {
      post: {
        summary: 'Generate MinIO/S3 presigned PUT URL',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Presigned URL generated' } },
      },
    },
    '/api/v1/content/{id}/assets/upload': {
      post: {
        summary: 'Upload binary video directly to MinIO via backend proxy',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Uploaded to MinIO with SHA-256 checksum' } },
      },
    },
    '/api/v1/content/{id}/assets': {
      get: {
        summary: 'List media assets for a content item',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Media assets list' } },
      },
    },
    '/api/v1/content/{id}/renditions': {
      get: {
        summary: 'List transcoded renditions and thumbnails for a content item',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Renditions and thumbnails' } },
      },
    },
    '/api/v1/content/{id}/assets/complete': {
      post: {
        summary: 'Complete upload and enqueue idempotent processing job',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Job enqueued' } },
      },
    },
    '/api/v1/processing-jobs': {
      get: {
        summary: 'List media processing jobs (media_ops / administrator)',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Processing jobs' } },
      },
    },
    '/api/v1/processing-jobs/{id}/retry': {
      post: {
        summary: 'Retry failed/dead-letter processing job',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Job re-queued' } },
      },
    },
    '/api/v1/plans': {
      get: {
        summary: 'List subscription plans',
        tags: ['Subscriptions'],
        responses: { '200': { description: 'Plans list' } },
      },
    },
    '/api/v1/subscriptions/me': {
      get: {
        summary: 'Get current user subscriptions',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'User subscriptions' } },
      },
    },
    '/api/v1/subscriptions/checkout': {
      post: {
        summary: 'Sandbox checkout to activate a plan',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Subscription activated' } },
      },
    },
    '/api/v1/entitlements/me': {
      get: {
        summary: 'Get current user entitlements',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Entitlements' } },
      },
    },
    '/api/v1/webhooks/payments': {
      post: {
        summary: 'Payment sandbox webhook (HMAC verified & deduplicated)',
        tags: ['Webhooks'],
        responses: { '200': { description: 'Processed or deduplicated' } },
      },
    },
    '/api/v1/playback/sessions': {
      post: {
        summary: 'Start playback session (enforces live subscription & concurrent stream limit)',
        tags: ['Playback'],
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Playback session started' },
          '403': { description: 'No active subscription or entitlement' },
          '409': { description: 'Concurrent stream limit reached' },
        },
      },
    },
    '/api/v1/playback/sessions/{id}/heartbeat': {
      post: {
        summary: 'Heartbeat session and sync watch progress',
        tags: ['Playback'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Heartbeat acknowledged' } },
      },
    },
    '/api/v1/playback/sessions/{id}': {
      delete: {
        summary: 'End playback session',
        tags: ['Playback'],
        security: [{ bearerAuth: [] }],
        responses: { '204': { description: 'Session revoked' } },
      },
    },
    '/api/v1/stream/{assetId}': {
      get: {
        summary: 'Verify signed playback URL + live subscription & return HLS manifest',
        tags: ['Playback'],
        responses: { '200': { description: 'HLS manifest or JSON manifest' } },
      },
    },
    '/api/v1/playlists': {
      get: {
        summary: 'List user playlists',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Playlists' } },
      },
      post: {
        summary: 'Create playlist',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/v1/watch-history': {
      get: {
        summary: 'Get user watch history',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Watch history' } },
      },
    },
    '/api/v1/watch-progress/{contentId}': {
      put: {
        summary: 'Update watch progress',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/api/v1/playlists/{id}': {
      get: {
        summary: 'Get playlist with items (owner or public)',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Playlist detail' } },
      },
      patch: {
        summary: 'Update playlist (owner only)',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        summary: 'Delete playlist (owner only)',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '204': { description: 'Deleted' } },
      },
    },
    '/api/v1/playlists/{id}/items': {
      post: {
        summary: 'Add content item to playlist',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Item added' } },
      },
    },
    '/api/v1/playlists/{id}/items/{contentId}': {
      delete: {
        summary: 'Remove content item from playlist',
        tags: ['Playlists'],
        security: [{ bearerAuth: [] }],
        responses: { '204': { description: 'Item removed' } },
      },
    },
    '/api/v1/admin/users/{userId}/subscriptions': {
      get: {
        summary: 'Inspect user subscriptions (subscription_support / administrator)',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'User subscriptions' } },
      },
    },
    '/api/v1/admin/users': {
      get: {
        summary: 'Search and paginate users with current subscription status',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Users list' } },
      },
    },
    '/api/v1/admin/users/{userId}/entitlements': {
      get: {
        summary: 'List active entitlements for a user',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'User entitlements' } },
      },
      post: {
        summary: 'Grant manual/promo entitlement (writes immutable audit_logs)',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '201': { description: 'Entitlement granted' } },
      },
    },
    '/api/v1/admin/entitlements/{id}': {
      delete: {
        summary: 'Revoke a direct entitlement (writes immutable audit_logs)',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '204': { description: 'Entitlement revoked' } },
      },
    },
    '/api/v1/admin/audit-logs': {
      get: {
        summary: 'List recent immutable audit logs',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Audit logs list' } },
      },
    },
    '/api/v1/admin/subscriptions/{id}': {
      patch: {
        summary: 'Update subscription status (writes immutable audit_logs)',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Subscription updated' } },
      },
    },
    '/api/v1/processing/validate': {
      post: {
        summary: '[FastAPI :8000] Validate media MIME, size & container integrity',
        tags: ['Media Python'],
        responses: { '200': { description: 'Valid media payload' } },
      },
    },
    '/api/v1/processing/jobs': {
      post: {
        summary: '[FastAPI :8000] Submit idempotent processing job',
        tags: ['Media Python'],
        responses: { '201': { description: 'Job processed or skipped idempotently' } },
      },
    },
    '/api/v1/recommendations/{userId}': {
      get: {
        summary: '[FastAPI :8000] Personalized recommendations with cold-start fallback',
        tags: ['Recommendations Python'],
        responses: { '200': { description: 'Ranked recommendations' } },
      },
    },
    '/api/v1/analytics/overview': {
      get: {
        summary: '[FastAPI :8000] Platform viewing analytics overview',
        tags: ['Analytics Python'],
        responses: { '200': { description: 'Analytics summary' } },
      },
    },
    '/api/v1/analytics/content/{contentId}': {
      get: {
        summary: '[FastAPI :8000] Per-title watch metrics',
        tags: ['Analytics Python'],
        responses: { '200': { description: 'Content analytics' } },
      },
    },
  },
} as const;
