import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { AppError } from '../utils/errors';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        return next(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid route parameters', parsed.error.flatten())
        );
      }
      req.params = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        return next(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', parsed.error.flatten())
        );
      }
      req.query = parsed.data;
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        return next(
          new AppError(400, 'VALIDATION_ERROR', 'Invalid request body', parsed.error.flatten())
        );
      }
      req.body = parsed.data;
    }

    next();
  };
}
