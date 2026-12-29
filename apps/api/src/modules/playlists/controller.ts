import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function listMyPlaylists(req: Request, res: Response, next: NextFunction) {
  try {
    const playlists = await service.listMyPlaylists(req.user!.id);
    res.json({ playlists });
  } catch (err) {
    next(err);
  }
}

export async function getPlaylist(req: Request, res: Response, next: NextFunction) {
  try {
    const playlist = await service.getPlaylist(req.params.id as string, req.user!.id);
    res.json({ playlist });
  } catch (err) {
    next(err);
  }
}

export async function createPlaylist(req: Request, res: Response, next: NextFunction) {
  try {
    const playlist = await service.createPlaylist(
      req.user!.id,
      req.body.name,
      req.body.isPublic
    );
    res.status(201).json({ playlist });
  } catch (err) {
    next(err);
  }
}

export async function updatePlaylist(req: Request, res: Response, next: NextFunction) {
  try {
    const playlist = await service.updatePlaylist(req.params.id as string, req.user!.id, req.body);
    res.json({ playlist });
  } catch (err) {
    next(err);
  }
}

export async function deletePlaylist(req: Request, res: Response, next: NextFunction) {
  try {
    await service.deletePlaylist(req.params.id as string, req.user!.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function addItem(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await service.addItem(
      req.params.id as string,
      req.user!.id,
      req.body.contentId,
      req.body.position
    );
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
}

export async function removeItem(req: Request, res: Response, next: NextFunction) {
  try {
    await service.removeItem(
      req.params.id as string,
      req.user!.id,
      req.params.contentId as string
    );
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function getWatchHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const history = await service.getWatchHistory(req.user!.id);
    res.json({ history });
  } catch (err) {
    next(err);
  }
}

export async function updateWatchProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const progress = await service.updateWatchProgress(
      req.user!.id,
      req.params.contentId as string,
      req.body.positionSeconds,
      req.body.durationSeconds,
      req.body.completed
    );
    res.json({ progress });
  } catch (err) {
    next(err);
  }
}
