import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Errors } from '../utils/errors';

export type RoleName =
  | 'viewer'
  | 'content_editor'
  | 'media_ops'
  | 'subscription_support'
  | 'administrator';

export interface AuthUser {
  id: string;
  email: string;
  role: RoleName;
}

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: RoleName;
  type: 'access';
}

export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Missing or invalid Authorization header'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access' || !decoded.sub || !decoded.role) {
      return next(Errors.unauthorized('Invalid access token'));
    }
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };
    next();
  } catch {
    next(Errors.unauthorized('Access token expired or invalid'));
  }
}

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(Errors.unauthorized('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        Errors.forbidden(
          `Role '${req.user.role}' is not permitted to perform this action`
        )
      );
    }
    next();
  };
}
