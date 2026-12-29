import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://streamsphere:streamsphere_dev_password@localhost:5432/streamsphere';

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

const useSsl =
  DATABASE_URL.includes('rds.amazonaws.com') ||
  DATABASE_URL.includes('sslmode=require');

const pgConnectionString = useSsl
  ? DATABASE_URL.replace(/([?&])sslmode=[^&]*(&?)/, (_m, p1, p2) =>
      p1 === '?' && p2 ? '?' : p1 === '&' && p2 ? '&' : ''
    )
  : DATABASE_URL;

async function main() {
  const pool = new pg.Pool({
    connectionString: pgConnectionString,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const files = (await fs.readdir(MIGRATIONS_DIR))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const { rows: appliedRows } = await client.query(
      'SELECT filename FROM schema_migrations ORDER BY filename'
    );
    const applied = new Set(appliedRows.map((r) => r.filename));

    let appliedCount = 0;
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[migrate] Skipping already applied: ${file}`);
        continue;
      }

      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      console.log(`[migrate] Applying ${file}...`);

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        appliedCount += 1;
        console.log(`[migrate] Applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    console.log(
      `[migrate] Done. ${appliedCount} new migration(s) applied (${files.length} total).`
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] Migration failed:', err);
  process.exit(1);
});
