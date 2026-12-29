import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import { createSessionSchema, heartbeatSchema, streamQuerySchema } from './schema';

export const playbackRouter = Router();
playbackRouter.use(authenticate);
playbackRouter.post(
  '/sessions',
  validate({ body: createSessionSchema }),
  controller.startSession
);
playbackRouter.post(
  '/sessions/:id/heartbeat',
  validate({ body: heartbeatSchema }),
  controller.heartbeat
);
playbackRouter.delete('/sessions/:id', controller.endSession);

export const streamRouter = Router();
streamRouter.get(
  '/:assetId',
  validate({ query: streamQuerySchema }),
  controller.streamAsset
);
