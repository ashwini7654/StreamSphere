import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.refreshToken',
      'password',
      'password_hash',
      'accessToken',
      'refreshToken',
      'token',
      'secret',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'streamsphere-api',
    env: env.NODE_ENV,
  },
});
