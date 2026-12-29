import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function startSession(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.startSession(
      {
        userId: req.user!.id,
        assetId: req.body.assetId,
        deviceFingerprint: req.body.deviceFingerprint,
        deviceName: req.body.deviceName,
      },
      req.requestId
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function heartbeat(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.heartbeat(
      req.params.id as string,
      req.user!.id,
      req.body.positionSeconds,
      req.body.durationSeconds
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function endSession(req: Request, res: Response, next: NextFunction) {
  try {
    await service.endSession(req.params.id as string, req.user!.id, req.requestId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function streamAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.query.token as string;
    const manifest = await service.authorizeAndBuildManifest(req.params.assetId as string, token);

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    if (req.accepts('application/json') && !req.accepts('application/vnd.apple.mpegurl')) {
      res.json(manifest);
      return;
    }

    const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
    for (const r of manifest.renditions) {
      const bandwidth = r.bitrate_kbps * 1000;
      const resolution =
        r.profile === '1080p'
          ? '1920x1080'
          : r.profile === '720p'
          ? '1280x720'
          : '854x480';
      lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${resolution}`);
      lines.push(`/${r.manifest_key}`);
    }

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.status(200).send(lines.join('\n') + '\n');
  } catch (err) {
    next(err);
  }
}
