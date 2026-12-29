import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import {
  adminGrantEntitlementSchema,
  adminListUsersQuerySchema,
  adminUpdateSubscriptionSchema,
  checkoutSchema,
} from './schema';

export const plansRouter = Router();
plansRouter.get('/', controller.listPlans);

export const subscriptionsRouter = Router();
subscriptionsRouter.get('/me', authenticate, controller.getMySubscription);
subscriptionsRouter.post(
  '/checkout',
  authenticate,
  validate({ body: checkoutSchema }),
  controller.checkout
);

export const entitlementsRouter = Router();
entitlementsRouter.get('/me', authenticate, controller.getMyEntitlements);

export const adminSubscriptionsRouter = Router();
adminSubscriptionsRouter.use(
  authenticate,
  requireRole('subscription_support', 'administrator')
);
adminSubscriptionsRouter.get(
  '/users',
  validate({ query: adminListUsersQuerySchema }),
  controller.adminListUsers
);
adminSubscriptionsRouter.get('/users/:userId/subscriptions', controller.adminGetUserSubscriptions);
adminSubscriptionsRouter.get('/users/:userId/entitlements', controller.adminGetUserEntitlements);
adminSubscriptionsRouter.post(
  '/users/:userId/entitlements',
  validate({ body: adminGrantEntitlementSchema }),
  controller.adminGrantEntitlement
);
adminSubscriptionsRouter.delete('/entitlements/:id', controller.adminRevokeEntitlement);
adminSubscriptionsRouter.patch(
  '/subscriptions/:id',
  validate({ body: adminUpdateSubscriptionSchema }),
  controller.adminUpdateSubscription
);
adminSubscriptionsRouter.get('/audit-logs', controller.adminListAuditLogs);
