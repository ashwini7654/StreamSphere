import crypto from 'node:crypto';
import { PoolClient } from 'pg';
import { env } from '../../config/env';
import { query, withTransaction } from '../../config/db';

export async function findAssetWithContent(assetId: string) {
  const { rows } = await query(
    `SELECT ma.id AS asset_id, ma.content_id, ma.storage_key, ma.status AS asset_status,
            c.title, c.slug, c.status AS content_status, c.duration_seconds
     FROM media_assets ma
     JOIN content_items c ON c.id = ma.content_id
     WHERE ma.id = $1`,
    [assetId]
  );
  return rows[0] ?? null;
}

export async function getAssetRenditions(assetId: string) {
  const { rows } = await query(
    `SELECT profile, codec, bitrate_kbps, manifest_key, status
     FROM renditions
     WHERE asset_id = $1
     ORDER BY bitrate_kbps ASC`,
    [assetId]
  );
  return rows;
}

export async function checkLiveAccess(
  client: PoolClient,
  userId: string,
  contentId: string
): Promise<{ allowed: boolean; maxConcurrentStreams: number }> {
  // Lock active subscription row if present
  const subRes = await client.query(
    `SELECT s.id, p.max_concurrent_streams
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1
       AND s.status = 'active'
       AND s.current_period_end > NOW()
     ORDER BY s.current_period_end DESC
     LIMIT 1
     FOR UPDATE OF s`,
    [userId]
  );

  if (subRes.rows[0]) {
    return {
      allowed: true,
      maxConcurrentStreams: subRes.rows[0].max_concurrent_streams,
    };
  }

  // Fallback: direct content entitlement
  const entRes = await client.query(
    `SELECT id
     FROM entitlements
     WHERE user_id = $1
       AND content_id = $2
       AND (expires_at IS NULL OR expires_at > NOW())
     LIMIT 1`,
    [userId, contentId]
  );

  if (entRes.rows[0]) {
    return { allowed: true, maxConcurrentStreams: 1 };
  }

  return { allowed: false, maxConcurrentStreams: 0 };
}

export async function createPlaybackSessionTx(input: {
  userId: string;
  assetId: string;
  contentId: string;
  deviceFingerprint: string;
  deviceName: string;
}) {
  return withTransaction(async (client: PoolClient) => {
    // Transaction-scoped advisory lock per user to serialize concurrent stream checks
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.userId]);

    const access = await checkLiveAccess(client, input.userId, input.contentId);
    if (!access.allowed) {
      return { status: 'NO_ENTITLEMENT' as const };
    }

    // Expire any stale sessions past their expires_at
    await client.query(
      `UPDATE playback_sessions
       SET status = 'expired', updated_at = NOW()
       WHERE user_id = $1 AND status = 'active' AND expires_at <= NOW()`,
      [input.userId]
    );

    const activeRes = await client.query<{ active_count: number }>(
      `SELECT COUNT(*)::int AS active_count
       FROM playback_sessions
       WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()`,
      [input.userId]
    );

    const activeCount = activeRes.rows[0]?.active_count ?? 0;
    if (activeCount >= access.maxConcurrentStreams) {
      return {
        status: 'LIMIT_REACHED' as const,
        activeCount,
        maxConcurrentStreams: access.maxConcurrentStreams,
      };
    }

    // Upsert device
    const deviceRes = await client.query(
      `INSERT INTO devices (user_id, device_fingerprint, device_name, last_seen_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id, device_fingerprint) DO UPDATE
         SET device_name = EXCLUDED.device_name,
             last_seen_at = NOW(),
             updated_at = NOW()
       RETURNING *`,
      [input.userId, input.deviceFingerprint, input.deviceName]
    );
    const device = deviceRes.rows[0];
    if (device.is_revoked) {
      return { status: 'DEVICE_REVOKED' as const };
    }

    const rawSessionSecret = crypto.randomUUID();
    const sessionTokenHash = crypto
      .createHash('sha256')
      .update(rawSessionSecret)
      .digest('hex');

    const sessionRes = await client.query(
      `INSERT INTO playback_sessions (
         user_id, asset_id, device_id, session_token_hash, status, expires_at
       )
       VALUES (
         $1,
         $2,
         $3,
         $4,
         'active',
         NOW() + ($5 || ' seconds')::interval
       )
       RETURNING *`,
      [
        input.userId,
        input.assetId,
        device.id,
        sessionTokenHash,
        env.PLAYBACK_SESSION_TTL_SECONDS,
      ]
    );

    return {
      status: 'CREATED' as const,
      session: sessionRes.rows[0],
      device,
    };
  });
}

export async function heartbeatSessionTx(input: {
  sessionId: string;
  userId: string;
  positionSeconds?: number;
  durationSeconds?: number;
}) {
  return withTransaction(async (client: PoolClient) => {
    const sessRes = await client.query(
      `SELECT ps.*, ma.content_id
       FROM playback_sessions ps
       JOIN media_assets ma ON ma.id = ps.asset_id
       WHERE ps.id = $1
       FOR UPDATE OF ps`,
      [input.sessionId]
    );
    const session = sessRes.rows[0];
    if (!session) {
      return { status: 'NOT_FOUND' as const };
    }
    if (session.user_id !== input.userId) {
      return { status: 'FORBIDDEN' as const };
    }
    if (session.status !== 'active' || new Date(session.expires_at).getTime() <= Date.now()) {
      return { status: 'SESSION_INACTIVE' as const };
    }

    const access = await checkLiveAccess(client, input.userId, session.content_id);
    if (!access.allowed) {
      await client.query(
        `UPDATE playback_sessions SET status = 'revoked', updated_at = NOW() WHERE id = $1`,
        [session.id]
      );
      return { status: 'NO_ENTITLEMENT' as const };
    }

    const updatedRes = await client.query(
      `UPDATE playback_sessions
       SET last_heartbeat_at = NOW(),
           expires_at = NOW() + ($2 || ' seconds')::interval,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [session.id, env.PLAYBACK_SESSION_TTL_SECONDS]
    );

    if (input.positionSeconds !== undefined) {
      const dur = input.durationSeconds ?? 0;
      const completed = dur > 0 && input.positionSeconds >= dur * 0.9;
      await client.query(
        `INSERT INTO watch_progress (user_id, content_id, position_seconds, duration_seconds, completed)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, content_id) DO UPDATE
           SET position_seconds = EXCLUDED.position_seconds,
               duration_seconds = GREATEST(watch_progress.duration_seconds, EXCLUDED.duration_seconds),
               completed = watch_progress.completed OR EXCLUDED.completed,
               updated_at = NOW()`,
        [input.userId, session.content_id, input.positionSeconds, dur, completed]
      );
    }

    return { status: 'OK' as const, session: updatedRes.rows[0] };
  });
}

export async function revokeSession(sessionId: string, userId: string) {
  const { rows } = await query(
    'SELECT id, user_id FROM playback_sessions WHERE id = $1',
    [sessionId]
  );
  if (!rows[0]) {
    return 'NOT_FOUND' as const;
  }
  if (rows[0].user_id !== userId) {
    return 'FORBIDDEN' as const;
  }
  await query(
    `UPDATE playback_sessions SET status = 'revoked', updated_at = NOW() WHERE id = $1`,
    [sessionId]
  );
  return 'REVOKED' as const;
}

export async function verifyStreamAuthorization(
  sessionId: string,
  userId: string,
  assetId: string
) {
  return withTransaction(async (client: PoolClient) => {
    const sessRes = await client.query(
      `SELECT ps.*, ma.content_id
       FROM playback_sessions ps
       JOIN media_assets ma ON ma.id = ps.asset_id
       WHERE ps.id = $1`,
      [sessionId]
    );
    const session = sessRes.rows[0];
    if (!session || session.user_id !== userId || session.asset_id !== assetId) {
      return { allowed: false, reason: 'SESSION_INVALID' as const };
    }
    if (session.status !== 'active' || new Date(session.expires_at).getTime() <= Date.now()) {
      return { allowed: false, reason: 'SESSION_EXPIRED' as const };
    }

    const access = await checkLiveAccess(client, userId, session.content_id);
    if (!access.allowed) {
      return { allowed: false, reason: 'SUBSCRIPTION_INACTIVE' as const };
    }

    return { allowed: true as const };
  });
}
