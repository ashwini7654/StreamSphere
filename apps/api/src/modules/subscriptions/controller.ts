import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function listPlans(_req: Request, res: Response, next: NextFunction) {
  try {
    const plans = await service.listPlans();
    res.json({ plans });
  } catch (err) {
    next(err);
  }
}

export async function getMySubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.getMySubscription(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function checkout(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.checkout(
      req.user!.id,
      req.user!.email,
      req.body.planCode,
      req.requestId
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getMyEntitlements(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.getMyEntitlements(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function adminGetUserSubscriptions(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const subscriptions = await service.adminGetUserSubscriptions(req.params.userId as string);
    res.json({ subscriptions });
  } catch (err) {
    next(err);
  }
}

export async function adminGrantEntitlement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const entitlement = await service.adminGrantEntitlement(
      req.params.userId as string,
      req.body,
      req.user!.id,
      req.requestId
    );
    res.status(201).json({ entitlement });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateSubscription(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const subscription = await service.adminUpdateSubscription(
      req.params.id as string,
      req.body.status,
      req.body.currentPeriodEnd,
      req.user!.id,
      req.requestId
    );
    res.json({ subscription });
  } catch (err) {
    next(err);
  }
}
