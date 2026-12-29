import crypto from 'node:crypto';
import { env } from '../config/env';
import { Errors } from '../utils/errors';

export interface PlaybackTokenPayload {
  user_id: string;
  asset_id: string;
  session_id: string;
  exp: number;
}

function hmacSign(data: string): string {
  return crypto
    .createHmac('sha256', env.PLAYBACK_SIGNING_SECRET)
    .update(data)
    .digest('base64url');
}

export function signPlaybackToken(
  payload: Omit<PlaybackTokenPayload, 'exp'>,
  ttlSeconds = env.PLAYBACK_URL_TTL_SECONDS
): { token: string; exp: number } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const fullPayload: PlaybackTokenPayload = { ...payload, exp };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = hmacSign(encoded);
  return { token: `${encoded}.${sig}`, exp };
}

export function buildSignedPlaybackUrl(
  assetId: string,
  userId: string,
  sessionId: string,
  ttlSeconds = env.PLAYBACK_URL_TTL_SECONDS
): { url: string; token: string; expiresAt: string } {
  const { token, exp } = signPlaybackToken(
    { user_id: userId, asset_id: assetId, session_id: sessionId },
    ttlSeconds
  );
  return {
    url: `/api/v1/stream/${assetId}?token=${encodeURIComponent(token)}`,
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyPlaybackToken(token: string): PlaybackTokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw Errors.unauthorized('Malformed playback token', 'INVALID_PLAYBACK_TOKEN');
  }

  const [encoded, sig] = parts;
  const expectedSig = hmacSign(encoded);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);

  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw Errors.unauthorized('Invalid playback token signature', 'INVALID_PLAYBACK_SIGNATURE');
  }

  let parsed: PlaybackTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PlaybackTokenPayload;
  } catch {
    throw Errors.unauthorized('Corrupt playback token payload', 'INVALID_PLAYBACK_TOKEN');
  }

  if (
    !parsed.user_id ||
    !parsed.asset_id ||
    !parsed.session_id ||
    typeof parsed.exp !== 'number'
  ) {
    throw Errors.unauthorized('Incomplete playback token payload', 'INVALID_PLAYBACK_TOKEN');
  }

  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    throw Errors.unauthorized('Playback token expired', 'PLAYBACK_TOKEN_EXPIRED');
  }

  return parsed;
}
