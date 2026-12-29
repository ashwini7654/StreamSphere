import fs from 'node:fs';
import path from 'node:path';
import { NextFunction, Request, Response } from 'express';
import { logger } from '../../config/logger';
import { getMediaObjectStream } from '../../integrations/s3';
import * as service from './service';

const SAMPLE_MP4_PATH = path.resolve(__dirname, '../../../assets/sample.mp4');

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

function streamLocalSampleMp4(req: Request, res: Response): void {
  const stat = fs.statSync(SAMPLE_MP4_PATH);
  const total = stat.size;
  const range = req.header('range');

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'no-store');

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(SAMPLE_MP4_PATH, { start, end }).pipe(res);
      return;
    }
  }

  res.status(200);
  res.setHeader('Content-Length', String(total));
  fs.createReadStream(SAMPLE_MP4_PATH).pipe(res);
}

export async function streamAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.query.token as string;
    const manifest = await service.authorizeAndBuildManifest(req.params.assetId as string, token);

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'no-store');

    const accept = req.header('accept') || '';
    if (req.query.format === 'hls' || accept.includes('application/vnd.apple.mpegurl')) {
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
      return;
    }

    if (accept === 'application/json') {
      res.json(manifest);
      return;
    }

    const range = req.header('range');
    if (manifest.storageKey) {
      const minioStream = await getMediaObjectStream(manifest.storageKey, range);
      if (minioStream) {
        logger.info(
          { assetId: manifest.assetId, storageKey: manifest.storageKey, servedFrom: 'minio' },
          'Streaming asset'
        );
        res.status(minioStream.statusCode);
        res.setHeader('Content-Type', minioStream.contentType);
        res.setHeader('Accept-Ranges', 'bytes');
        if (minioStream.contentLength !== undefined) {
          res.setHeader('Content-Length', String(minioStream.contentLength));
        }
        if (minioStream.contentRange) {
          res.setHeader('Content-Range', minioStream.contentRange);
        }
        minioStream.body.pipe(res);
        return;
      }
    }

    logger.info(
      { assetId: manifest.assetId, storageKey: manifest.storageKey, servedFrom: 'sample-fallback' },
      'Streaming asset'
    );
    streamLocalSampleMp4(req, res);
  } catch (err) {
    next(err);
  }
}
