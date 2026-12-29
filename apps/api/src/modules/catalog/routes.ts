import express, { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import {
  completeUploadSchema,
  createContentSchema,
  listContentQuerySchema,
  presignUploadSchema,
  updateContentSchema,
} from './schema';

const router = Router();

router.get('/', validate({ query: listContentQuerySchema }), controller.listContent);
router.get('/:slugOrId', controller.getContent);

router.post(
  '/',
  authenticate,
  requireRole('content_editor', 'administrator'),
  validate({ body: createContentSchema }),
  controller.createContent
);

router.patch(
  '/:id',
  authenticate,
  requireRole('content_editor', 'administrator'),
  validate({ body: updateContentSchema }),
  controller.updateContent
);

router.delete(
  '/:id',
  authenticate,
  requireRole('content_editor', 'administrator'),
  controller.deleteContent
);

router.get(
  '/:id/assets',
  authenticate,
  requireRole('content_editor', 'media_ops', 'administrator'),
  controller.listContentAssets
);

router.get(
  '/:id/renditions',
  authenticate,
  requireRole('content_editor', 'media_ops', 'administrator'),
  controller.listContentRenditions
);

router.post(
  '/:id/assets/presign-upload',
  authenticate,
  requireRole('content_editor', 'media_ops', 'administrator'),
  validate({ body: presignUploadSchema }),
  controller.presignUpload
);

router.post(
  '/:id/assets/upload',
  authenticate,
  requireRole('content_editor', 'media_ops', 'administrator'),
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '500mb' }),
  controller.uploadDirect
);

router.post(
  '/:id/assets/complete',
  authenticate,
  requireRole('content_editor', 'media_ops', 'administrator'),
  validate({ body: completeUploadSchema }),
  controller.completeUpload
);

export default router;
