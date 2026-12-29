import { z } from 'zod';

export const createPlaylistSchema = z.object({
  name: z.string().min(1).max(120),
  isPublic: z.boolean().default(false),
});

export const updatePlaylistSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  isPublic: z.boolean().optional(),
});

export const addPlaylistItemSchema = z.object({
  contentId: z.string().uuid(),
  position: z.number().int().min(0).default(0),
});

export const updateWatchProgressSchema = z.object({
  positionSeconds: z.number().int().min(0),
  durationSeconds: z.number().int().min(0),
  completed: z.boolean().optional(),
});
