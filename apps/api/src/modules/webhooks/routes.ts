import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import { paymentWebhookSchema } from './schema';

const router = Router();

router.post(
  '/payments',
  validate({ body: paymentWebhookSchema }),
  controller.paymentWebhook
);

export default router;
