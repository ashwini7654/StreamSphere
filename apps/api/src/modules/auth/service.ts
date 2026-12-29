import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { withTransaction } from '../../config/db';
import { sendWelcomeEmail } from '../../integrations/email';
import { writeAuditLog } from '../../utils/audit';
import { Errors } from '../../utils/errors';
import * as repo from './repository';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueAccessToken(user: repo.UserRow): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role_name,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

function issueRefreshToken(user: repo.UserRow): { token: string; expiresAt: Date } {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      sub: user.id,
      jti,
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return { token, expiresAt };
}

function sanitizeUser(user: repo.UserRow) {
  return {
    id: user.id,
    email: user.email,
    role: user.role_name,
    status: user.status,
    createdAt: user.created_at,
  };
}

export async function register(
  email: string,
  password: string,
  requestId: string
) {
  const existing = await repo.findUserByEmail(email);
  if (existing) {
    throw Errors.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await repo.createViewerUser(email, passwordHash);

  const accessToken = issueAccessToken(user);
  const refresh = issueRefreshToken(user);
  await repo.storeRefreshToken(user.id, hashToken(refresh.token), refresh.expiresAt);

  await writeAuditLog({
    actorId: user.id,
    action: 'auth.register',
    entityType: 'user',
    entityId: user.id,
    metadata: { email: user.email, role: user.role_name },
    requestId,
  });

  void sendWelcomeEmail(user.email);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken: refresh.token,
  };
}

export async function login(
  email: string,
  password: string,
  requestId: string
) {
  const user = await repo.findUserByEmail(email);
  if (!user) {
    throw Errors.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (user.status !== 'active') {
    throw Errors.forbidden('Account is not active', 'ACCOUNT_INACTIVE');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const accessToken = issueAccessToken(user);
  const refresh = issueRefreshToken(user);
  await repo.storeRefreshToken(user.id, hashToken(refresh.token), refresh.expiresAt);

  await writeAuditLog({
    actorId: user.id,
    action: 'auth.login',
    entityType: 'user',
    entityId: user.id,
    metadata: { role: user.role_name },
    requestId,
  });

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken: refresh.token,
  };
}

export async function refreshTokens(refreshToken: string) {
  let decoded: { sub?: string; type?: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as {
      sub?: string;
      type?: string;
    };
  } catch {
    throw Errors.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw Errors.unauthorized('Invalid refresh token payload', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(refreshToken);

  return withTransaction(async (client) => {
    const stored = await repo.findRefreshTokenForUpdate(tokenHash, client);
    if (!stored) {
      throw Errors.unauthorized('Refresh token not recognized', 'INVALID_REFRESH_TOKEN');
    }

    if (stored.revoked_at !== null) {
      // Reuse detected: revoke all tokens for this user
      await repo.revokeAllUserRefreshTokens(stored.user_id, client);
      throw Errors.unauthorized(
        'Refresh token reuse detected; all sessions revoked',
        'REFRESH_TOKEN_REUSED'
      );
    }

    if (new Date(stored.expires_at).getTime() <= Date.now()) {
      await repo.revokeRefreshToken(tokenHash, undefined, client);
      throw Errors.unauthorized('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');
    }

    const user = await repo.findUserById(stored.user_id);
    if (!user || user.status !== 'active') {
      throw Errors.unauthorized('User not active', 'ACCOUNT_INACTIVE');
    }

    const nextAccessToken = issueAccessToken(user);
    const nextRefresh = issueRefreshToken(user);
    const nextHash = hashToken(nextRefresh.token);

    await repo.revokeRefreshToken(tokenHash, nextHash, client);
    await repo.storeRefreshToken(user.id, nextHash, nextRefresh.expiresAt, client);

    return {
      user: sanitizeUser(user),
      accessToken: nextAccessToken,
      refreshToken: nextRefresh.token,
    };
  });
}

export async function logout(refreshToken: string): Promise<void> {
  const tokenHash = hashToken(refreshToken);
  await repo.revokeRefreshToken(tokenHash);
}

export async function getMe(userId: string) {
  const user = await repo.findUserById(userId);
  if (!user) {
    throw Errors.notFound('User not found');
  }
  return sanitizeUser(user);
}
