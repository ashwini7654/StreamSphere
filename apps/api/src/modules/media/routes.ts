import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import { listJobsQuerySchema } from './schema';

const router = Router();

router.get(
  '/',
  authenticate,
  requireRole('media_ops', 'administrator'),
  validate({ query: listJobsQuerySchema }),
  controller.listJobs
);

router.post(
  '/:id/retry',
  authenticate,
  requireRole('media_ops', 'administrator'),
  controller.retryJob
);

export default router;
