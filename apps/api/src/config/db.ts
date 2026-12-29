import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';
import { logger } from './logger';

const useSsl =
  env.DATABASE_URL.includes('rds.amazonaws.com') ||
  env.DATABASE_URL.includes('sslmode=require');

const pgConnectionString = useSsl
  ? env.DATABASE_URL.replace(/([?&])sslmode=[^&]*(&?)/, (_m, p1, p2) =>
      p1 === '?' && p2 ? '?' : p1 === '&' && p2 ? '&' : ''
    )
  : env.DATABASE_URL;

export const pool = new Pool({
  connectionString: pgConnectionString,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected PostgreSQL pool error');
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
