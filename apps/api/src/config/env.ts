import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().default('streamsphere'),
  POSTGRES_USER: z.string().default('streamsphere'),
  POSTGRES_PASSWORD: z.string().default('streamsphere_dev_password'),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().default('streamsphere_minio'),
  S3_SECRET_KEY: z.string().default('streamsphere_minio_password'),
  S3_BUCKET_MEDIA: z.string().default('streamsphere-media'),
  S3_BUCKET_THUMBNAILS: z.string().default('streamsphere-thumbnails'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_FROM: z.string().default('no-reply@streamsphere.local'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-streamsphere-min-32'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-streamsphere-min-32'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  PLAYBACK_SIGNING_SECRET: z.string().min(16).default('dev-playback-signing-secret-streamsphere'),
  PLAYBACK_URL_TTL_SECONDS: z.coerce.number().int().positive().default(180),
  PLAYBACK_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  PAYMENT_WEBHOOK_SECRET: z.string().min(8).default('dev-payment-webhook-secret'),
});

const parsed = envSchema.parse(process.env);

const resolvedDatabaseUrl =
  parsed.DATABASE_URL ||
  `postgresql://${encodeURIComponent(parsed.POSTGRES_USER)}:${encodeURIComponent(
    parsed.POSTGRES_PASSWORD
  )}@${parsed.POSTGRES_HOST}:${parsed.POSTGRES_PORT}/${parsed.POSTGRES_DB}`;

export const env = {
  ...parsed,
  DATABASE_URL: resolvedDatabaseUrl,
};
