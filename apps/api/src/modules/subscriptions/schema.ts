import { z } from 'zod';

export const checkoutSchema = z.object({
  planCode: z.string().min(1),
});

export const adminGrantEntitlementSchema = z.object({
  contentId: z.string().uuid().optional(),
  planId: z.string().uuid().optional(),
  source: z.enum(['subscription', 'manual', 'promo', 'purchase']).default('manual'),
  expiresAt: z.string().datetime().optional(),
}).refine((d) => Boolean(d.contentId || d.planId), {
  message: 'Either contentId or planId must be provided',
});

export const adminUpdateSubscriptionSchema = z.object({
  status: z.enum(['active', 'expired', 'canceled', 'past_due']),
  planCode: z.string().min(1).optional(),
  currentPeriodEnd: z.string().datetime().optional(),
});

export const adminListUsersQuerySchema = z.object({
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
