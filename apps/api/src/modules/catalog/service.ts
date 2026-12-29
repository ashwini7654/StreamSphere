import crypto from 'node:crypto';
import { redis } from '../../config/redis';
import { logger } from '../../config/logger';
import { createPresignedUploadUrl, uploadMediaObject } from '../../integrations/s3';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';
import * as repo from './repository';

export async function listCategories() {
  return repo.listCategories();
}

export async function listContentAssets(contentId: string) {
  const content = await repo.findContentBySlugOrId(contentId);
  if (!content) {
    throw Errors.notFound('Content item not found');
  }
  return repo.listContentAssets(content.id);
}

export async function listContentRenditions(contentId: string) {
  const content = await repo.findContentBySlugOrId(contentId);
  if (!content) {
    throw Errors.notFound('Content item not found');
  }
  return repo.listContentRenditionsAndThumbnails(content.id);
}

export async function listContent(filter: repo.ContentFilter) {
  return repo.listContent(filter);
}

export async function getContent(slugOrId: string) {
  const item = await repo.findContentBySlugOrId(slugOrId);
  if (!item) {
    throw Errors.notFound('Content item not found');
  }
  return item;
}

export async function createContent(
  data: Parameters<typeof repo.createContent>[0],
  requestId: string
) {
  try {
    const created = await repo.createContent(data);
    await writeAuditLog({
      actorId: data.createdBy,
      action: 'content.create',
      entityType: 'content_item',
      entityId: created.id,
      metadata: { slug: created.slug, status: created.status },
      requestId,
    });
    return created;
  } catch (err: unknown) {
    if ((err as { code?: string }).code === '23505') {
      throw Errors.conflict('Content with this slug already exists', 'SLUG_EXISTS');
    }
    throw err;
  }
}

export async function updateContent(
  id: string,
  data: Parameters<typeof repo.updateContent>[1],
  actorId: string,
  requestId: string
) {
  const updated = await repo.updateContent(id, data);
  if (!updated) {
    throw Errors.notFound('Content item not found');
  }
  await writeAuditLog({
    actorId,
    action: 'content.update',
    entityType: 'content_item',
    entityId: id,
    metadata: data as Record<string, unknown>,
    requestId,
  });
  return updated;
}

export async function deleteContent(id: string, actorId: string, requestId: string) {
  const deleted = await repo.deleteContent(id);
  if (!deleted) {
    throw Errors.notFound('Content item not found');
  }
  await writeAuditLog({
    actorId,
    action: 'content.delete',
    entityType: 'content_item',
    entityId: id,
    requestId,
  });
}

export async function presignAssetUpload(
  contentId: string,
  filename: string,
  mimeType: string
) {
  const content = await repo.findContentBySlugOrId(contentId);
  if (!content) {
    throw Errors.notFound('Content item not found');
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageKey = `raw/${content.slug}/${crypto.randomUUID()}-${safeName}`;
  const uploadUrl = await createPresignedUploadUrl(storageKey, mimeType);

  return {
    contentId: content.id,
    storageKey,
    uploadUrl,
    expiresInSeconds: 900,
  };
}

export async function uploadAssetDirect(
  contentId: string,
  filename: string,
  mimeType: string,
  fileBuffer: Buffer
) {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw Errors.badRequest('Uploaded media file cannot be empty', undefined, 'EMPTY_FILE');
  }
  const content = await repo.findContentBySlugOrId(contentId);
  if (!content) {
    throw Errors.notFound('Content item not found');
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageKey = `raw/${content.slug}/${crypto.randomUUID()}-${safeName}`;
  const checksumSha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  await uploadMediaObject(storageKey, fileBuffer, mimeType);

  return {
    contentId: content.id,
    storageKey,
    mimeType,
    fileSizeBytes: fileBuffer.length,
    checksumSha256,
  };
}

export async function completeAssetUpload(
  input: Parameters<typeof repo.completeAssetUploadAndEnqueueJob>[0],
  actorId: string,
  requestId: string
) {
  const content = await repo.findContentBySlugOrId(input.contentId);
  if (!content) {
    throw Errors.notFound('Content item not found');
  }

  const result = await repo.completeAssetUploadAndEnqueueJob(input);

  if (!result.deduplicated) {
    try {
      if (redis.status === 'wait') {
        await redis.connect();
      }
      if (redis.status === 'ready') {
        await redis.rpush('streamsphere:media:jobs', JSON.stringify(result.job));
      }
    } catch (err) {
      logger.warn({ err }, 'Failed to push processing job to Redis queue');
    }

    await writeAuditLog({
      actorId,
      action: 'media.asset.complete',
      entityType: 'processing_job',
      entityId: result.job.id,
      metadata: {
        assetId: result.asset.id,
        idempotencyKey: input.idempotencyKey,
      },
      requestId,
    });
  }

  return result;
}
