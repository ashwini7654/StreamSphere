import { PoolClient } from 'pg';
import { query } from '../../config/db';
import { RoleName } from '../../middleware/auth';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  status: string;
  role_name: RoleName;
  created_at: Date;
}

export interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by_hash: string | null;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const { rows } = await query<UserRow>(
    `SELECT u.id, u.email, u.password_hash, u.status, r.name AS role_name, u.created_at
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = $1`,
    [email]
  );
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const { rows } = await query<UserRow>(
    `SELECT u.id, u.email, u.password_hash, u.status, r.name AS role_name, u.created_at
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function createViewerUser(
  email: string,
  passwordHash: string
): Promise<UserRow> {
  const { rows } = await query<UserRow>(
    `WITH inserted AS (
       INSERT INTO users (email, password_hash, role_id, status)
       SELECT $1, $2, r.id, 'active'
       FROM roles r
       WHERE r.name = 'viewer'
       RETURNING id, email, password_hash, role_id, status, created_at
     )
     SELECT i.id, i.email, i.password_hash, i.status, r.name AS role_name, i.created_at
     FROM inserted i
     JOIN roles r ON r.id = i.role_id`,
    [email, passwordHash]
  );
  return rows[0];
}

export async function storeRefreshToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date,
  client?: PoolClient
): Promise<void> {
  const sql = `
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
    VALUES ($1, $2, $3)
  `;
  if (client) {
    await client.query(sql, [userId, tokenHash, expiresAt]);
  } else {
    await query(sql, [userId, tokenHash, expiresAt]);
  }
}

export async function findRefreshTokenForUpdate(
  tokenHash: string,
  client: PoolClient
): Promise<RefreshTokenRow | null> {
  const { rows } = await client.query<RefreshTokenRow>(
    `SELECT id, user_id, token_hash, expires_at, revoked_at, replaced_by_hash
     FROM refresh_tokens
     WHERE token_hash = $1
     FOR UPDATE`,
    [tokenHash]
  );
  return rows[0] ?? null;
}

export async function revokeRefreshToken(
  tokenHash: string,
  replacedByHash?: string,
  client?: PoolClient
): Promise<void> {
  const sql = `
    UPDATE refresh_tokens
    SET revoked_at = NOW(), replaced_by_hash = COALESCE($2, replaced_by_hash)
    WHERE token_hash = $1 AND revoked_at IS NULL
  `;
  if (client) {
    await client.query(sql, [tokenHash, replacedByHash ?? null]);
  } else {
    await query(sql, [tokenHash, replacedByHash ?? null]);
  }
}

export async function revokeAllUserRefreshTokens(
  userId: string,
  client?: PoolClient
): Promise<void> {
  const sql = `
    UPDATE refresh_tokens
    SET revoked_at = NOW()
    WHERE user_id = $1 AND revoked_at IS NULL
  `;
  if (client) {
    await client.query(sql, [userId]);
  } else {
    await query(sql, [userId]);
  }
}
