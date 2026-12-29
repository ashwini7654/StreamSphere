import { z } from 'zod';

export const listContentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.string().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  search: z.string().max(100).optional(),
});

export const createContentSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).regex(/^[a-z0-9-]+$/),
  description: z.string().max(2000).default(''),
  categoryId: z.string().uuid(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  maturityRating: z.string().max(20).default('PG'),
  durationSeconds: z.number().int().min(0).default(0),
});

export const updateContentSchema = createContentSchema.partial();

export const presignUploadSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100).default('video/mp4'),
});

export const completeUploadSchema = z.object({
  storageKey: z.string().min(1).max(500),
  mimeType: z.string().min(1).max(100).default('video/mp4'),
  fileSizeBytes: z.number().int().min(0),
  checksumSha256: z.string().min(8).max(128),
  idempotencyKey: z.string().min(4).max(200),
  jobType: z.string().min(1).max(100).default('transcode_hls'),
});
