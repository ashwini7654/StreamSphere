export const ROLES = [
  'viewer',
  'content_editor',
  'media_ops',
  'subscription_support',
  'administrator',
] as const;

export type RoleName = (typeof ROLES)[number];

export type ContentStatus = 'draft' | 'published' | 'archived';
export type ProcessingJobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'dead_letter';
export type SubscriptionStatus = 'active' | 'expired' | 'canceled' | 'past_due';
export type PlaybackSessionStatus = 'active' | 'expired' | 'revoked';
export type RenditionProfile = '480p' | '720p' | '1080p';
