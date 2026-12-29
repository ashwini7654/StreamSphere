import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';
import {
  addPlaylistItemSchema,
  createPlaylistSchema,
  updatePlaylistSchema,
  updateWatchProgressSchema,
} from './schema';

export const playlistsRouter = Router();
playlistsRouter.use(authenticate);
playlistsRouter.get('/', controller.listMyPlaylists);
playlistsRouter.post('/', validate({ body: createPlaylistSchema }), controller.createPlaylist);
playlistsRouter.get('/:id', controller.getPlaylist);
playlistsRouter.patch('/:id', validate({ body: updatePlaylistSchema }), controller.updatePlaylist);
playlistsRouter.delete('/:id', controller.deletePlaylist);
playlistsRouter.post(
  '/:id/items',
  validate({ body: addPlaylistItemSchema }),
  controller.addItem
);
playlistsRouter.delete('/:id/items/:contentId', controller.removeItem);

export const watchRouter = Router();
watchRouter.use(authenticate);
watchRouter.get('/watch-history', controller.getWatchHistory);
watchRouter.put(
  '/watch-progress/:contentId',
  validate({ body: updateWatchProgressSchema }),
  controller.updateWatchProgress
);
