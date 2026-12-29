import { Request } from 'express';
import pinoHttp from 'pino-http';
import { logger } from '../config/logger';

export const httpLoggerMiddleware = pinoHttp({
  logger,
  genReqId: (req) => (req as unknown as Request).requestId,
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customProps: (req) => ({
    requestId: (req as unknown as Request).requestId,
  }),
});
