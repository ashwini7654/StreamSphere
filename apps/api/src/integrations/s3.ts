import { Readable } from 'node:stream';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Errors } from '../utils/errors';

const s3Client = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  },
  requestHandler: {
    requestTimeout: 15000,
  } as Record<string, unknown>,
});

let bucketEnsured = false;

export async function ensureMediaBucketExists(): Promise<void> {
  if (bucketEnsured) return;
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET_MEDIA }));
    bucketEnsured = true;
  } catch {
    try {
      await s3Client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET_MEDIA }));
      bucketEnsured = true;
      logger.info({ bucket: env.S3_BUCKET_MEDIA }, 'Created MinIO media bucket');
    } catch (createErr) {
      logger.error({ err: createErr, bucket: env.S3_BUCKET_MEDIA }, 'Failed to ensure MinIO bucket');
      throw Errors.badGateway('Object storage bucket unavailable', 'S3_BUCKET_UNAVAILABLE');
    }
  }
}

export async function createPresignedUploadUrl(
  storageKey: string,
  mimeType: string,
  expiresInSeconds = 900
): Promise<string> {
  try {
    await ensureMediaBucketExists();
    const command = new PutObjectCommand({
      Bucket: env.S3_BUCKET_MEDIA,
      Key: storageKey,
      ContentType: mimeType,
    });
    return await getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
  } catch (err) {
    if (err instanceof Error && err.name === 'AppError') throw err;
    logger.error({ err, storageKey }, 'Failed to generate S3 presigned upload URL');
    throw Errors.badGateway('Object storage presign failed', 'S3_PRESIGN_FAILED');
  }
}

export async function uploadMediaObject(
  storageKey: string,
  body: Buffer,
  mimeType: string
): Promise<void> {
  try {
    await ensureMediaBucketExists();
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET_MEDIA,
        Key: storageKey,
        Body: body,
        ContentType: mimeType,
        ContentLength: body.length,
      })
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'AppError') throw err;
    logger.error({ err, storageKey }, 'Failed to upload media object to MinIO');
    throw Errors.badGateway('Failed to upload media file to object storage', 'S3_UPLOAD_FAILED');
  }
}

export interface MediaStreamResult {
  body: Readable;
  contentType: string;
  contentLength?: number;
  contentRange?: string;
  statusCode: 200 | 206;
}

export async function getMediaObjectStream(
  storageKey: string,
  rangeHeader?: string
): Promise<MediaStreamResult | null> {
  try {
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET_MEDIA,
      Key: storageKey,
      ...(rangeHeader ? { Range: rangeHeader } : {}),
    });
    const out = await s3Client.send(command);
    if (!out.Body) return null;

    return {
      body: out.Body as Readable,
      contentType: out.ContentType || 'video/mp4',
      contentLength: out.ContentLength,
      contentRange: out.ContentRange,
      statusCode: out.ContentRange ? 206 : 200,
    };
  } catch {
    return null;
  }
}
