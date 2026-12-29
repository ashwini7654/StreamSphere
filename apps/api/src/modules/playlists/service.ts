import { Errors } from '../../utils/errors';
import * as repo from './repository';

export async function listMyPlaylists(userId: string) {
  return repo.listUserPlaylists(userId);
}

export async function getPlaylist(playlistId: string, userId: string) {
  const playlist = await repo.getPlaylistWithItems(playlistId);
  if (!playlist) {
    throw Errors.notFound('Playlist not found');
  }
  if (!playlist.is_public && playlist.user_id !== userId) {
    throw Errors.forbidden('You do not have access to this playlist');
  }
  return playlist;
}

export async function createPlaylist(userId: string, name: string, isPublic: boolean) {
  return repo.createPlaylist(userId, name, isPublic);
}

async function assertOwnership(playlistId: string, userId: string) {
  const playlist = await repo.findPlaylistById(playlistId);
  if (!playlist) {
    throw Errors.notFound('Playlist not found');
  }
  if (playlist.user_id !== userId) {
    throw Errors.forbidden('Only the playlist owner can modify this playlist');
  }
  return playlist;
}

export async function updatePlaylist(
  playlistId: string,
  userId: string,
  data: { name?: string; isPublic?: boolean }
) {
  await assertOwnership(playlistId, userId);
  return repo.updatePlaylist(playlistId, data);
}

export async function deletePlaylist(playlistId: string, userId: string) {
  await assertOwnership(playlistId, userId);
  await repo.deletePlaylist(playlistId);
}

export async function addItem(
  playlistId: string,
  userId: string,
  contentId: string,
  position: number
) {
  await assertOwnership(playlistId, userId);
  return repo.addPlaylistItem(playlistId, contentId, position);
}

export async function removeItem(
  playlistId: string,
  userId: string,
  contentId: string
) {
  await assertOwnership(playlistId, userId);
  const removed = await repo.removePlaylistItem(playlistId, contentId);
  if (!removed) {
    throw Errors.notFound('Playlist item not found');
  }
}

export async function getWatchHistory(userId: string) {
  return repo.getWatchHistory(userId);
}

export async function updateWatchProgress(
  userId: string,
  contentId: string,
  positionSeconds: number,
  durationSeconds: number,
  completed?: boolean
) {
  return repo.upsertWatchProgress(
    userId,
    contentId,
    positionSeconds,
    durationSeconds,
    completed
  );
}
