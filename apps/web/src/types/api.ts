export type RoleName =
  | 'viewer'
  | 'content_editor'
  | 'media_ops'
  | 'subscription_support'
  | 'administrator';

export interface User {
  id: string;
  email: string;
  role: RoleName;
  status: string;
  createdAt?: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface MediaAsset {
  id: string;
  storage_key: string;
  mime_type: string;
  file_size_bytes: number;
  status: string;
  created_at: string;
}

export interface ContentItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: 'draft' | 'published' | 'archived';
  maturity_rating: string;
  duration_seconds: number;
  category_id: string;
  category_name: string;
  category_slug: string;
  created_at: string;
  updated_at?: string;
  assets?: MediaAsset[];
}

export interface ContentListResponse {
  items: ContentItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  price_cents: number;
  max_concurrent_streams: number;
  billing_interval: 'monthly' | 'yearly';
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  plan_code?: string;
  plan_name?: string;
  max_concurrent_streams?: number;
  status: 'active' | 'expired' | 'canceled' | 'past_due';
  current_period_start: string;
  current_period_end: string;
}

export interface Playlist {
  id: string;
  user_id: string;
  name: string;
  is_public: boolean;
  created_at: string;
}

export interface PlaylistItem {
  id: string;
  content_id: string;
  position: number;
  title: string;
  slug: string;
  duration_seconds: number;
}

export interface PlaylistWithItems extends Playlist {
  items: PlaylistItem[];
}

export interface WatchHistoryItem {
  id: string;
  content_id: string;
  title: string;
  slug: string;
  maturity_rating: string;
  position_seconds: number;
  duration_seconds: number;
  completed: boolean;
  updated_at: string;
}

export interface ProcessingJob {
  id: string;
  asset_id: string;
  content_id: string;
  content_title?: string;
  content_slug?: string;
  storage_key: string;
  job_type: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'dead_letter';
  idempotency_key: string;
  attempt_count: number;
  max_attempts: number;
  last_error: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface ProcessingJobsResponse {
  jobs: ProcessingJob[];
  summary: Record<'queued' | 'running' | 'completed' | 'failed' | 'dead_letter', number>;
  page: number;
  limit: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Rendition {
  id: string;
  asset_id: string;
  profile: '480p' | '720p' | '1080p';
  codec: string;
  bitrate_kbps: number;
  manifest_key: string;
  status: string;
}

export interface Thumbnail {
  id: string;
  content_id: string;
  storage_key: string;
  width: number;
  height: number;
  is_primary: boolean;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  role: RoleName;
  status: string;
  created_at: string;
  subscription_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
  plan_code: string | null;
  plan_name: string | null;
}

export interface AdminEntitlement {
  id: string;
  user_id: string;
  content_id: string | null;
  plan_id: string | null;
  source: string;
  expires_at: string | null;
  content_title?: string | null;
  content_slug?: string | null;
  plan_code?: string | null;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata_json: Record<string, unknown>;
  request_id: string;
  created_at: string;
}

export interface PlaybackSessionStartResponse {
  sessionId: string;
  playbackUrl: string;
  token: string;
  urlExpiresAt: string;
  sessionExpiresAt: string;
}

export interface RecommendedItem {
  content_id: string;
  title: string;
  slug: string;
  category_slug: string;
  score: number;
  reason: string;
}

export interface RecommendationsResponse {
  user_id: string;
  strategy: string;
  generated_at: string;
  items: RecommendedItem[];
}

export interface AnalyticsOverview {
  total_views: number;
  avg_completion_rate: number;
  top_categories: Array<{ name: string; slug: string; views: number }>;
  top_content_items: Array<{
    content_id: string;
    title: string;
    slug: string;
    views: number;
    completion_rate: number;
  }>;
  subscriptions: {
    active: number;
    expired: number;
    canceled: number;
    past_due: number;
  };
}
