import { redis } from '../../config/redis';
import { logger } from '../../config/logger';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';
import * as repo from './repository';

export async function listJobs(status?: string, page = 1, limit = 50) {
  return repo.listProcessingJobs(status, page, limit);
}

export async function retryJob(id: string, actorId: string, requestId: string) {
  const existing = await repo.findProcessingJobById(id);
  if (!existing) {
    throw Errors.notFound('Processing job not found');
  }

  const updated = await repo.retryProcessingJob(id);
  if (!updated) {
    throw Errors.conflict(
      `Job in status '${existing.status}' cannot be retried`,
      'INVALID_JOB_STATE'
    );
  }

  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    if (redis.status === 'ready') {
      await redis.rpush('streamsphere:media:jobs', JSON.stringify(updated));
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to push retried job to Redis queue');
  }

  await writeAuditLog({
    actorId,
    action: 'media.job.retry',
    entityType: 'processing_job',
    entityId: id,
    metadata: { previousStatus: existing.status },
    requestId,
  });

  return updated;
}
