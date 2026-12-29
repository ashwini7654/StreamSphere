import { z } from 'zod';

export const listJobsQuerySchema = z.object({
  status: z.enum(['queued', 'running', 'completed', 'failed', 'dead_letter']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
