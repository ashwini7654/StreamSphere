import { PoolClient } from 'pg';
import { withTransaction } from '../../config/db';
import { verifyPaymentWebhookSignature } from '../../integrations/webhookVerifier';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';

export interface PaymentWebhookInput {
  eventId: string;
  eventType: 'subscription.activated' | 'subscription.expired' | 'subscription.canceled';
  userId: string;
  planCode?: string;
  subscriptionId?: string;
}

export async function handlePaymentWebhook(
  rawBody: string,
  signatureHeader: string | undefined,
  payload: PaymentWebhookInput,
  requestId: string
) {
  if (!verifyPaymentWebhookSignature(rawBody, signatureHeader)) {
    throw Errors.unauthorized('Invalid webhook HMAC signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  return withTransaction(async (client: PoolClient) => {
    const insertEvent = await client.query(
      `INSERT INTO payment_webhook_events (event_id, event_type, payload_json)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING id`,
      [payload.eventId, payload.eventType, rawBody]
    );

    if (!insertEvent.rows[0]) {
      return { deduplicated: true, eventId: payload.eventId };
    }

    if (payload.eventType === 'subscription.activated') {
      if (!payload.planCode) {
        throw Errors.badRequest('planCode is required for subscription.activated');
      }
      const planRes = await client.query('SELECT id, billing_interval FROM plans WHERE code = $1', [
        payload.planCode,
      ]);
      const plan = planRes.rows[0];
      if (!plan) {
        throw Errors.notFound(`Plan '${payload.planCode}' not found`);
      }
      await client.query(
        `UPDATE subscriptions SET status = 'canceled', updated_at = NOW()
         WHERE user_id = $1 AND status = 'active'`,
        [payload.userId]
      );
      const days = plan.billing_interval === 'yearly' ? 365 : 30;
      await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, status, current_period_start, current_period_end)
         VALUES ($1, $2, 'active', NOW(), NOW() + ($3 || ' days')::interval)`,
        [payload.userId, plan.id, days]
      );
    } else {
      const nextStatus =
        payload.eventType === 'subscription.expired' ? 'expired' : 'canceled';
      if (payload.subscriptionId) {
        await client.query(
          `UPDATE subscriptions
           SET status = $2,
               current_period_start = CASE WHEN $2 = 'expired' THEN LEAST(current_period_start, NOW() - interval '2 seconds') ELSE current_period_start END,
               current_period_end = CASE WHEN $2 = 'expired' THEN NOW() - interval '1 second' ELSE current_period_end END,
               updated_at = NOW()
           WHERE id = $1 AND user_id = $3`,
          [payload.subscriptionId, nextStatus, payload.userId]
        );
      } else {
        await client.query(
          `UPDATE subscriptions
           SET status = $2,
               current_period_start = CASE WHEN $2 = 'expired' THEN LEAST(current_period_start, NOW() - interval '2 seconds') ELSE current_period_start END,
               current_period_end = CASE WHEN $2 = 'expired' THEN NOW() - interval '1 second' ELSE current_period_end END,
               updated_at = NOW()
           WHERE user_id = $1 AND status = 'active'`,
          [payload.userId, nextStatus]
        );
      }
    }

    await writeAuditLog(
      {
        actorId: null,
        action: `webhook.${payload.eventType}`,
        entityType: 'user',
        entityId: payload.userId,
        metadata: { eventId: payload.eventId, planCode: payload.planCode },
        requestId,
      },
      client
    );

    return { deduplicated: false, eventId: payload.eventId };
  });
}
