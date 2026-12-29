import { z } from 'zod';

export const createSessionSchema = z.object({
  assetId: z.string().uuid(),
  deviceFingerprint: z.string().min(2).max(200),
  deviceName: z.string().min(1).max(120).default('Web Browser'),
});

export const heartbeatSchema = z.object({
  positionSeconds: z.number().int().min(0).optional(),
  durationSeconds: z.number().int().min(0).optional(),
});

export const streamQuerySchema = z.object({
  token: z.string().min(1),
  format: z.enum(['hls', 'mp4']).optional(),
});
