import { sendSubscriptionUpdateEmail } from '../../integrations/email';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';
import * as repo from './repository';

export async function listPlans() {
  return repo.listPlans();
}

export async function getMySubscription(userId: string) {
  const active = await repo.getActiveSubscription(userId);
  const history = await repo.listUserSubscriptions(userId);
  return { active, history };
}

export async function checkout(
  userId: string,
  userEmail: string,
  planCode: string,
  requestId: string
) {
  const plan = await repo.findPlanByCode(planCode);
  if (!plan) {
    throw Errors.notFound(`Plan '${planCode}' not found`);
  }

  const subscription = await repo.activateSubscriptionCheckout(
    userId,
    plan.id,
    plan.billing_interval
  );

  await writeAuditLog({
    actorId: userId,
    action: 'subscription.checkout',
    entityType: 'subscription',
    entityId: subscription.id,
    metadata: { planCode: plan.code, priceCents: plan.price_cents },
    requestId,
  });

  void sendSubscriptionUpdateEmail(userEmail, 'active', plan.name);

  return { subscription, plan };
}

export async function getMyEntitlements(userId: string) {
  const activeSubscription = await repo.getActiveSubscription(userId);
  const entitlements = await repo.listUserEntitlements(userId);
  return {
    hasActiveSubscription: Boolean(activeSubscription),
    activeSubscription,
    entitlements,
  };
}

export async function adminGetUserSubscriptions(userId: string) {
  return repo.listUserSubscriptions(userId);
}

export async function adminGrantEntitlement(
  userId: string,
  input: { contentId?: string; planId?: string; source: string; expiresAt?: string },
  actorId: string,
  requestId: string
) {
  const entitlement = await repo.grantEntitlement({ userId, ...input });
  await writeAuditLog({
    actorId,
    action: 'admin.entitlement.grant',
    entityType: 'entitlement',
    entityId: entitlement.id,
    metadata: { targetUserId: userId, ...input },
    requestId,
  });
  return entitlement;
}

export async function adminUpdateSubscription(
  subscriptionId: string,
  status: string,
  currentPeriodEnd: string | undefined,
  actorId: string,
  requestId: string
) {
  const updated = await repo.updateSubscriptionStatus(
    subscriptionId,
    status,
    currentPeriodEnd
  );
  if (!updated) {
    throw Errors.notFound('Subscription not found');
  }
  await writeAuditLog({
    actorId,
    action: 'admin.subscription.update',
    entityType: 'subscription',
    entityId: subscriptionId,
    metadata: { status, currentPeriodEnd },
    requestId,
  });
  return updated;
}
