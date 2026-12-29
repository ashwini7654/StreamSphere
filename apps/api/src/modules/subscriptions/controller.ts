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
      req.requestId,
      req.body.planCode
    );
    res.json({ subscription });
  } catch (err) {
    next(err);
  }
}

export async function adminListUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const { search, page, limit } = req.query as unknown as {
      search?: string;
      page?: number;
      limit?: number;
    };
    const users = await service.adminListUsers(search, page, limit);
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function adminGetUserEntitlements(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const entitlements = await service.adminGetUserEntitlements(req.params.userId as string);
    res.json({ entitlements });
  } catch (err) {
    next(err);
  }
}

export async function adminRevokeEntitlement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    await service.adminRevokeEntitlement(
      req.params.id as string,
      req.user!.id,
      req.requestId
    );
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function adminListAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const logs = await service.adminListAuditLogs(30);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
}
