import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://streamsphere:streamsphere_dev_password@localhost:5432/streamsphere';

const DEFAULT_DEV_PASSWORD = 'StreamSphereDev!2026';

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
    await client.query('BEGIN');

    // 1. Seed Roles
    const roles = [
      { name: 'viewer', description: 'Standard streaming subscriber/viewer' },
      { name: 'content_editor', description: 'Catalog and metadata editor' },
      { name: 'media_ops', description: 'Media ingestion and transcoding operator' },
      { name: 'subscription_support', description: 'Billing and entitlement support agent' },
      { name: 'administrator', description: 'Full platform administrator' },
    ];

    for (const role of roles) {
      await client.query(
        `INSERT INTO roles (name, description)
         VALUES ($1, $2)
         ON CONFLICT (name) DO NOTHING`,
        [role.name, role.description]
      );
    }

    const { rows: roleRows } = await client.query('SELECT id, name FROM roles');
    const roleMap = new Map(roleRows.map((r) => [r.name, r.id]));

    // 2. Seed 1 Synthetic User per Role
    const passwordHash = await bcrypt.hash(DEFAULT_DEV_PASSWORD, 10);
    const users = [
      { email: 'viewer@streamsphere.local', role: 'viewer' },
      { email: 'editor@streamsphere.local', role: 'content_editor' },
      { email: 'mediaops@streamsphere.local', role: 'media_ops' },
      { email: 'support@streamsphere.local', role: 'subscription_support' },
      { email: 'admin@streamsphere.local', role: 'administrator' },
    ];

    for (const user of users) {
      await client.query(
        `INSERT INTO users (email, password_hash, role_id, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (email) DO NOTHING`,
        [user.email, passwordHash, roleMap.get(user.role)]
      );
    }

    const { rows: userRows } = await client.query('SELECT id, email FROM users');
    const userMap = new Map(userRows.map((u) => [u.email, u.id]));

    // 3. Seed 3 Subscription Plans
    const plans = [
      {
        code: 'basic',
        name: 'Basic',
        price_cents: 999,
        max_concurrent_streams: 1,
        billing_interval: 'monthly',
      },
      {
        code: 'standard',
        name: 'Standard',
        price_cents: 1499,
        max_concurrent_streams: 2,
        billing_interval: 'monthly',
      },
      {
        code: 'premium',
        name: 'Premium',
        price_cents: 1999,
        max_concurrent_streams: 4,
        billing_interval: 'monthly',
      },
    ];

    for (const plan of plans) {
      await client.query(
        `INSERT INTO plans (code, name, price_cents, max_concurrent_streams, billing_interval)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO NOTHING`,
        [
          plan.code,
          plan.name,
          plan.price_cents,
          plan.max_concurrent_streams,
          plan.billing_interval,
        ]
      );
    }

    const { rows: planRows } = await client.query('SELECT id, code FROM plans');
    const planMap = new Map(planRows.map((p) => [p.code, p.id]));

    // 4. Seed Active & Expired Sample Subscriptions (deterministic IDs for idempotency)
    const sampleSubscriptions = [
      {
        id: '11111111-1111-4111-8111-111111111101',
        user_id: userMap.get('viewer@streamsphere.local'),
        plan_id: planMap.get('standard'),
        status: 'active',
        startOffsetDays: -5,
        endOffsetDays: 25,
      },
      {
        id: '11111111-1111-4111-8111-111111111102',
        user_id: userMap.get('support@streamsphere.local'),
        plan_id: planMap.get('basic'),
        status: 'expired',
        startOffsetDays: -60,
        endOffsetDays: -30,
      },
    ];

    for (const sub of sampleSubscriptions) {
      await client.query(
        `INSERT INTO subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end)
         VALUES (
           $1,
           $2,
           $3,
           $4,
           NOW() + ($5 || ' days')::interval,
           NOW() + ($6 || ' days')::interval
         )
         ON CONFLICT (id) DO NOTHING`,
        [sub.id, sub.user_id, sub.plan_id, sub.status, sub.startOffsetDays, sub.endOffsetDays]
      );
    }

    // 5. Seed Categories
    const categories = [
      { name: 'Technology', slug: 'technology' },
      { name: 'Documentaries', slug: 'documentaries' },
      { name: 'Sci-Fi', slug: 'sci-fi' },
    ];

    for (const cat of categories) {
      await client.query(
        `INSERT INTO categories (name, slug)
         VALUES ($1, $2)
         ON CONFLICT (slug) DO NOTHING`,
        [cat.name, cat.slug]
      );
    }

    const { rows: categoryRows } = await client.query('SELECT id, slug FROM categories');
    const categoryMap = new Map(categoryRows.map((c) => [c.slug, c.id]));

    // 6. Seed 5 Catalog Content Items, Media Assets, Renditions, and Processing Jobs
    const editorId = userMap.get('editor@streamsphere.local');
    const catalog = [
      {
        title: 'Distributed Systems at Scale',
        slug: 'distributed-systems-at-scale',
        description: 'Deep dive into consensus, partitioning, and resilient streaming architectures.',
        category: 'technology',
        status: 'published',
        maturity_rating: 'PG',
        duration_seconds: 2400,
      },
      {
        title: 'Orbital Horizons',
        slug: 'orbital-horizons',
        description: 'Documentary exploring next-generation deep-space telemetry and propulsion.',
        category: 'documentaries',
        status: 'published',
        maturity_rating: 'G',
        duration_seconds: 3120,
      },
      {
        title: 'Neon Meridian',
        slug: 'neon-meridian',
        description: 'Sci-fi anthology set aboard a lunar relay station.',
        category: 'sci-fi',
        status: 'published',
        maturity_rating: 'PG-13',
        duration_seconds: 2850,
      },
      {
        title: 'Codec Internals: AV1 & HLS',
        slug: 'codec-internals-av1-hls',
        description: 'Technical walkthrough of adaptive bitrate packaging and keyframes.',
        category: 'technology',
        status: 'published',
        maturity_rating: 'G',
        duration_seconds: 1860,
      },
      {
        title: 'Zero-Trust Media Pipelines',
        slug: 'zero-trust-media-pipelines',
        description: 'Draft episode covering signed playback leases and token rotation.',
        category: 'technology',
        status: 'draft',
        maturity_rating: 'PG',
        duration_seconds: 1500,
      },
    ];

    for (const item of catalog) {
      await client.query(
        `INSERT INTO content_items (
           title, slug, description, category_id, status, maturity_rating, duration_seconds, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (slug) DO NOTHING`,
        [
          item.title,
          item.slug,
          item.description,
          categoryMap.get(item.category),
          item.status,
          item.maturity_rating,
          item.duration_seconds,
          editorId,
        ]
      );

      const { rows: contentRows } = await client.query(
        'SELECT id FROM content_items WHERE slug = $1',
        [item.slug]
      );
      const contentId = contentRows[0].id;
      const storageKey = `raw/${item.slug}/master.mp4`;

      await client.query(
        `INSERT INTO media_assets (
           content_id, storage_key, mime_type, file_size_bytes, checksum_sha256, status
         )
         VALUES ($1, $2, 'video/mp4', 104857600, $3, $4)
         ON CONFLICT (storage_key) DO NOTHING`,
        [
          contentId,
          storageKey,
          `sha256-seed-${item.slug}`,
          item.status === 'published' ? 'ready' : 'processing',
        ]
      );

      const { rows: assetRows } = await client.query(
        'SELECT id FROM media_assets WHERE storage_key = $1',
        [storageKey]
      );
      const assetId = assetRows[0].id;

      const profiles = [
        { profile: '480p', bitrate: 1200 },
        { profile: '720p', bitrate: 2800 },
        { profile: '1080p', bitrate: 5500 },
      ];

      for (const p of profiles) {
        await client.query(
          `INSERT INTO renditions (asset_id, profile, codec, bitrate_kbps, manifest_key, status)
           VALUES ($1, $2, 'h264', $3, $4, $5)
           ON CONFLICT (asset_id, profile) DO NOTHING`,
          [
            assetId,
            p.profile,
            p.bitrate,
            `hls/${item.slug}/${p.profile}/index.m3u8`,
            item.status === 'published' ? 'ready' : 'pending',
          ]
        );
      }

      await client.query(
        `INSERT INTO processing_jobs (
           asset_id, job_type, status, idempotency_key, attempt_count, max_attempts, payload_json
         )
         VALUES ($1, 'transcode_hls', $2, $3, $4, 3, $5::jsonb)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          assetId,
          item.status === 'published' ? 'completed' : 'queued',
          `seed-transcode-${item.slug}`,
          item.status === 'published' ? 1 : 0,
          JSON.stringify({ slug: item.slug, profiles: ['480p', '720p', '1080p'] }),
        ]
      );
    }

    await client.query('COMMIT');

    // Print summary counts
    const counts = {};
    for (const table of [
      'roles',
      'users',
      'plans',
      'subscriptions',
      'categories',
      'content_items',
      'media_assets',
      'renditions',
      'processing_jobs',
    ]) {
      const { rows } = await client.query(`SELECT COUNT(*)::int AS count FROM ${table}`);
      counts[table] = rows[0].count;
    }

    console.log('[seed] Seed complete. Table row counts:', JSON.stringify(counts));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[seed] Seed failed:', err);
  process.exit(1);
});
