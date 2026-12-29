import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function paymentWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const rawBody =
      (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
    const sig = req.header('x-webhook-signature');
    const result = await service.handlePaymentWebhook(
      rawBody,
      sig,
      req.body,
      req.requestId
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
