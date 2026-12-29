import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../config/logger';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false,
  connectionTimeout: 3000,
  greetingTimeout: 3000,
});

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  if (env.NODE_ENV === 'test') {
    logger.debug({ to: input.to, subject: input.subject }, 'Skipping SMTP send in test env');
    return true;
  }

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return true;
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : err, to: input.to, subject: input.subject },
      'SMTP unreachable; email notification logged as fallback'
    );
    return false;
  }
}

export async function sendWelcomeEmail(to: string): Promise<boolean> {
  return sendEmail({
    to,
    subject: 'Welcome to StreamSphere',
    text: 'Your StreamSphere account has been created. Choose a plan to start streaming.',
  });
}

export async function sendSubscriptionUpdateEmail(
  to: string,
  status: string,
  planName: string
): Promise<boolean> {
  return sendEmail({
    to,
    subject: `StreamSphere Subscription Update: ${status}`,
    text: `Your ${planName} subscription is now ${status}.`,
  });
}

export async function sendTranscodeFailedAlertEmail(
  to: string,
  assetId: string,
  reason: string
): Promise<boolean> {
  return sendEmail({
    to,
    subject: `StreamSphere Media Alert: Transcode Failed (${assetId})`,
    text: `Processing failed for asset ${assetId}. Reason: ${reason}`,
  });
}
