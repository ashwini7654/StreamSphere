import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function listJobs(req: Request, res: Response, next: NextFunction) {
  try {
    const { status, page, limit } = req.query as unknown as {
      status?: string;
      page?: number;
      limit?: number;
    };
    const data = await service.listJobs(status, page, limit);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function retryJob(req: Request, res: Response, next: NextFunction) {
  try {
    const job = await service.retryJob(req.params.id as string, req.user!.id, req.requestId);
    res.json({ job });
  } catch (err) {
    next(err);
  }
}
