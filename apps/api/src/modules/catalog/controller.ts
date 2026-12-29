import { NextFunction, Request, Response } from 'express';
import * as service from './service';

export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try {
    const categories = await service.listCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
}

export async function listContentAssets(req: Request, res: Response, next: NextFunction) {
  try {
    const assets = await service.listContentAssets(req.params.id as string);
    res.json({ assets });
  } catch (err) {
    next(err);
  }
}

export async function listContentRenditions(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listContentRenditions(req.params.id as string);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function listContent(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.listContent(req.query as never);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getContent(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await service.getContent(req.params.slugOrId as string);
    res.json({ item });
  } catch (err) {
    next(err);
  }
}

export async function createContent(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await service.createContent(
      { ...req.body, createdBy: req.user!.id },
      req.requestId
    );
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
}

export async function updateContent(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await service.updateContent(
      req.params.id as string,
      req.body,
      req.user!.id,
      req.requestId
    );
    res.json({ item });
  } catch (err) {
    next(err);
  }
}

export async function deleteContent(req: Request, res: Response, next: NextFunction) {
  try {
    await service.deleteContent(req.params.id as string, req.user!.id, req.requestId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function presignUpload(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.presignAssetUpload(
      req.params.id as string,
      req.body.filename,
      req.body.mimeType
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function uploadDirect(req: Request, res: Response, next: NextFunction) {
  try {
    const filename = req.header('x-filename') || 'upload.mp4';
    const mimeType = req.header('content-type') || 'video/mp4';
    const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const result = await service.uploadAssetDirect(
      req.params.id as string,
      filename,
      mimeType,
      fileBuffer
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function completeUpload(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.completeAssetUpload(
      { ...req.body, contentId: req.params.id as string },
      req.user!.id,
      req.requestId
    );
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
}
