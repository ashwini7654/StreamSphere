import { query } from '../../config/db';

export async function listUserPlaylists(userId: string) {
  const { rows } = await query(
    'SELECT * FROM playlists WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return rows;
}

export interface PlaylistRow {
  id: string;
  user_id: string;
  name: string;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

export async function findPlaylistById(id: string): Promise<PlaylistRow | null> {
  const { rows } = await query<PlaylistRow>('SELECT * FROM playlists WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function getPlaylistWithItems(id: string) {
  const playlist = await findPlaylistById(id);
  if (!playlist) return null;

  const { rows: items } = await query(
    `SELECT pi.id, pi.content_id, pi.position, pi.created_at,
            c.title, c.slug, c.duration_seconds
     FROM playlist_items pi
     JOIN content_items c ON c.id = pi.content_id
     WHERE pi.playlist_id = $1
     ORDER BY pi.position ASC, pi.created_at ASC`,
    [id]
  );
  return { ...playlist, items };
}

export async function createPlaylist(userId: string, name: string, isPublic: boolean) {
  const { rows } = await query(
    `INSERT INTO playlists (user_id, name, is_public)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [userId, name, isPublic]
  );
  return rows[0];
}

export async function updatePlaylist(
  id: string,
  data: { name?: string; isPublic?: boolean }
) {
  const { rows } = await query(
    `UPDATE playlists
     SET name = COALESCE($2, name),
         is_public = COALESCE($3, is_public),
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, data.name ?? null, data.isPublic ?? null]
  );
  return rows[0] ?? null;
}

export async function deletePlaylist(id: string): Promise<void> {
  await query('DELETE FROM playlists WHERE id = $1', [id]);
}

export async function addPlaylistItem(
  playlistId: string,
  contentId: string,
  position: number
) {
  const { rows } = await query(
    `INSERT INTO playlist_items (playlist_id, content_id, position)
     VALUES ($1, $2, $3)
     ON CONFLICT (playlist_id, content_id) DO UPDATE
       SET position = EXCLUDED.position, updated_at = NOW()
     RETURNING *`,
    [playlistId, contentId, position]
  );
  return rows[0];
}

export async function removePlaylistItem(
  playlistId: string,
  contentId: string
): Promise<boolean> {
  const { rowCount } = await query(
    'DELETE FROM playlist_items WHERE playlist_id = $1 AND content_id = $2',
    [playlistId, contentId]
  );
  return (rowCount ?? 0) > 0;
}

export async function getWatchHistory(userId: string) {
  const { rows } = await query(
    `SELECT wp.*, c.title, c.slug, c.maturity_rating
     FROM watch_progress wp
     JOIN content_items c ON c.id = wp.content_id
     WHERE wp.user_id = $1
     ORDER BY wp.updated_at DESC`,
    [userId]
  );
  return rows;
}

export async function upsertWatchProgress(
  userId: string,
  contentId: string,
  positionSeconds: number,
  durationSeconds: number,
  completed?: boolean
) {
  const isCompleted =
    completed ?? (durationSeconds > 0 && positionSeconds >= durationSeconds * 0.9);
  const { rows } = await query(
    `INSERT INTO watch_progress (user_id, content_id, position_seconds, duration_seconds, completed)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, content_id) DO UPDATE
       SET position_seconds = EXCLUDED.position_seconds,
           duration_seconds = EXCLUDED.duration_seconds,
           completed = EXCLUDED.completed,
           updated_at = NOW()
     RETURNING *`,
    [userId, contentId, positionSeconds, durationSeconds, isCompleted]
  );
  return rows[0];
}
