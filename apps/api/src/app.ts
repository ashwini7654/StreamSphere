import cors from 'cors';
import express, { Request } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { checkDatabaseHealth } from './config/db';
import { openApiSpec } from './config/openapi';
import { checkRedisHealth } from './config/redis';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { httpLoggerMiddleware } from './middleware/httpLogger';
import { requestIdMiddleware } from './middleware/requestId';
import authRoutes from './modules/auth/routes';
import catalogRoutes from './modules/catalog/routes';
import mediaRoutes from './modules/media/routes';
import { playbackRouter, streamRouter } from './modules/playback/routes';
import { playlistsRouter, watchRouter } from './modules/playlists/routes';
import {
  adminSubscriptionsRouter,
  entitlementsRouter,
  plansRouter,
  subscriptionsRouter,
} from './modules/subscriptions/routes';
import webhookRoutes from './modules/webhooks/routes';

export function createApp() {
  const app = express();

  app.use(requestIdMiddleware);
  app.use(httpLoggerMiddleware);
  app.use(helmet());
  app.use(cors());
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  // Health & Readiness
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'streamsphere-api',
      version: '0.2.0',
    });
  });

  app.get('/ready', async (_req, res) => {
    const [dbOk, redisOk] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);
    const ready = dbOk && redisOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'degraded',
      checks: {
        postgres: dbOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
      },
    });
  });

  // OpenAPI Docs
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });

  // Versioned API v1 routes
  const v1 = express.Router();
  v1.use('/auth', authRoutes);
  v1.use('/content', catalogRoutes);
  v1.use('/processing-jobs', mediaRoutes);
  v1.use('/plans', plansRouter);
  v1.use('/subscriptions', subscriptionsRouter);
  v1.use('/entitlements', entitlementsRouter);
  v1.use('/admin', adminSubscriptionsRouter);
  v1.use('/webhooks', webhookRoutes);
  v1.use('/playback', playbackRouter);
  v1.use('/stream', streamRouter);
  v1.use('/playlists', playlistsRouter);
  v1.use('/', watchRouter);

  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
