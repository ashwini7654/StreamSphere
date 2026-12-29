import { buildSignedPlaybackUrl, verifyPlaybackToken } from '../../integrations/playbackSigner';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';
import * as repo from './repository';

export async function startSession(
  input: {
    userId: string;
    assetId: string;
    deviceFingerprint: string;
    deviceName: string;
  },
  requestId: string
) {
  const asset = await repo.findAssetWithContent(input.assetId);
  if (!asset) {
    throw Errors.notFound('Media asset not found');
  }

  const result = await repo.createPlaybackSessionTx({
    userId: input.userId,
    assetId: input.assetId,
    contentId: asset.content_id,
    deviceFingerprint: input.deviceFingerprint,
    deviceName: input.deviceName,
  });

  if (result.status === 'NO_ENTITLEMENT') {
    throw Errors.forbidden(
      'Active subscription or content entitlement required for playback',
      'ENTITLEMENT_REQUIRED'
    );
  }
  if (result.status === 'DEVICE_REVOKED') {
    throw Errors.forbidden('This device has been revoked', 'DEVICE_REVOKED');
  }
  if (result.status === 'LIMIT_REACHED') {
    throw Errors.conflict(
      `Concurrent stream limit reached (${result.activeCount}/${result.maxConcurrentStreams})`,
      'MAX_CONCURRENT_STREAMS_REACHED',
      {
        activeStreams: result.activeCount,
        maxConcurrentStreams: result.maxConcurrentStreams,
      }
    );
  }

  const signed = buildSignedPlaybackUrl(
    input.assetId,
    input.userId,
    result.session.id
  );

  await writeAuditLog({
    actorId: input.userId,
    action: 'playback.session.start',
    entityType: 'playback_session',
    entityId: result.session.id,
    metadata: { assetId: input.assetId, deviceId: result.device.id },
    requestId,
  });

  return {
    sessionId: result.session.id,
    playbackUrl: signed.url,
    token: signed.token,
    urlExpiresAt: signed.expiresAt,
    sessionExpiresAt: result.session.expires_at,
  };
}

export async function heartbeat(
  sessionId: string,
  userId: string,
  positionSeconds?: number,
  durationSeconds?: number
) {
  const result = await repo.heartbeatSessionTx({
    sessionId,
    userId,
    positionSeconds,
    durationSeconds,
  });

  if (result.status === 'NOT_FOUND') {
    throw Errors.notFound('Playback session not found');
  }
  if (result.status === 'FORBIDDEN') {
    throw Errors.forbidden('Cannot heartbeat another user session');
  }
  if (result.status === 'SESSION_INACTIVE') {
    throw Errors.unauthorized('Playback session expired or revoked', 'SESSION_INACTIVE');
  }
  if (result.status === 'NO_ENTITLEMENT') {
    throw Errors.forbidden(
      'Subscription is no longer active; playback session revoked',
      'ENTITLEMENT_REQUIRED'
    );
  }

  return {
    sessionId: result.session.id,
    status: result.session.status,
    lastHeartbeatAt: result.session.last_heartbeat_at,
    expiresAt: result.session.expires_at,
  };
}

export async function endSession(sessionId: string, userId: string, requestId: string) {
  const status = await repo.revokeSession(sessionId, userId);
  if (status === 'NOT_FOUND') {
    throw Errors.notFound('Playback session not found');
  }
  if (status === 'FORBIDDEN') {
    throw Errors.forbidden('Cannot end another user session');
  }
  await writeAuditLog({
    actorId: userId,
    action: 'playback.session.end',
    entityType: 'playback_session',
    entityId: sessionId,
    requestId,
  });
}

export async function authorizeAndBuildManifest(assetId: string, token: string) {
  const payload = verifyPlaybackToken(token);
  if (payload.asset_id !== assetId) {
    throw Errors.forbidden('Playback token does not match requested asset', 'ASSET_MISMATCH');
  }

  const authz = await repo.verifyStreamAuthorization(
    payload.session_id,
    payload.user_id,
    assetId
  );

  if (!authz.allowed) {
    if (authz.reason === 'SUBSCRIPTION_INACTIVE') {
      throw Errors.forbidden(
        'Subscription or entitlement is no longer active',
        'ENTITLEMENT_REQUIRED'
      );
    }
    throw Errors.unauthorized(
      'Playback session is inactive or expired',
      authz.reason
    );
  }

  const [asset, renditions] = await Promise.all([
    repo.findAssetWithContent(assetId),
    repo.getAssetRenditions(assetId),
  ]);
  return {
    assetId,
    sessionId: payload.session_id,
    storageKey: asset?.storage_key ?? null,
    renditions,
  };
}
