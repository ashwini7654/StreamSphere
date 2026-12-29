import crypto from 'node:crypto';
import { env } from '../config/env';

export function computePaymentWebhookSignature(payload: string): string {
  return crypto
    .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');
}

export function verifyPaymentWebhookSignature(
  payload: string,
  providedSignature: string | undefined
): boolean {
  if (!providedSignature) {
    return false;
  }

  const expected = computePaymentWebhookSignature(payload);
  const providedClean = providedSignature.replace(/^sha256=/, '').trim();

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedClean, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
