import { z } from 'zod';

export const paymentWebhookSchema = z.object({
  eventId: z.string().min(1).max(200),
  eventType: z.enum([
    'subscription.activated',
    'subscription.expired',
    'subscription.canceled',
  ]),
  userId: z.string().uuid(),
  planCode: z.string().min(1).optional(),
  subscriptionId: z.string().uuid().optional(),
});
