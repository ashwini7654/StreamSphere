import cors from 'cors';
import express, { Request } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { checkDatabaseHealth, query } from './config/db';
import { openApiSpec } from './config/openapi';
import { checkRedisHealth } from './config/redis';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { httpLoggerMiddleware } from './middleware/httpLogger';
import { requestIdMiddleware } from './middleware/requestId';
import authRoutes from './modules/auth/routes';
import { listCategories } from './modules/catalog/controller';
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
  let totalHttpRequests = 0;

  app.use(requestIdMiddleware);
  app.use((_req, _res, next) => {
    totalHttpRequests += 1;
    next();
  });
  app.use(httpLoggerMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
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

  app.get('/metrics', async (_req, res) => {
    let activeSessions = 0;
    let jobRows: Array<{ status: string; cnt: number }> = [];
    try {
      const sRes = await query<{ cnt: number }>(
        "SELECT COUNT(*)::int AS cnt FROM playback_sessions WHERE status = 'active' AND expires_at > NOW()"
      );
      activeSessions = sRes.rows[0]?.cnt ?? 0;
      const jRes = await query<{ status: string; cnt: number }>(
        'SELECT status, COUNT(*)::int AS cnt FROM processing_jobs GROUP BY status'
      );
      jobRows = jRes.rows;
    } catch {
      // Return zeroed metrics if DB is temporarily unreachable
    }

    const lines = [
      '# HELP streamsphere_api_http_requests_total Total HTTP requests handled',
      '# TYPE streamsphere_api_http_requests_total counter',
      `streamsphere_api_http_requests_total ${totalHttpRequests}`,
      '# HELP streamsphere_playback_sessions_active Active non-expired playback sessions',
      '# TYPE streamsphere_playback_sessions_active gauge',
      `streamsphere_playback_sessions_active ${activeSessions}`,
      '# HELP streamsphere_processing_jobs_total Processing jobs by status',
      '# TYPE streamsphere_processing_jobs_total gauge',
      ...jobRows.map(
        (r) => `streamsphere_processing_jobs_total{status="${r.status}"} ${r.cnt}`
      ),
    ];
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(lines.join('\n') + '\n');
  });

  // OpenAPI Docs
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });

  // Versioned API v1 routes
  const v1 = express.Router();
  v1.get('/categories', listCategories);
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
