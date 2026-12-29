import { PoolClient } from 'pg';
import { query, withTransaction } from '../../config/db';

export interface ContentFilter {
  page: number;
  limit: number;
  category?: string;
  status?: string;
  search?: string;
}

export async function listCategories() {
  const { rows } = await query(
    'SELECT id, name, slug, created_at FROM categories ORDER BY name ASC'
  );
  return rows;
}

export async function listContentAssets(contentId: string) {
  const { rows } = await query(
    `SELECT id, content_id, storage_key, mime_type, file_size_bytes, checksum_sha256, status, created_at, updated_at
     FROM media_assets
     WHERE content_id = $1
     ORDER BY created_at DESC`,
    [contentId]
  );
  return rows;
}

export async function listContentRenditionsAndThumbnails(contentId: string) {
  const { rows: renditions } = await query(
    `SELECT r.id, r.asset_id, r.profile, r.codec, r.bitrate_kbps, r.manifest_key, r.status, r.created_at
     FROM renditions r
     JOIN media_assets ma ON ma.id = r.asset_id
     WHERE ma.content_id = $1
     ORDER BY r.bitrate_kbps ASC`,
    [contentId]
  );
  const { rows: thumbnails } = await query(
    `SELECT id, content_id, storage_key, width, height, is_primary, created_at
     FROM thumbnails
     WHERE content_id = $1
     ORDER BY is_primary DESC, created_at DESC`,
    [contentId]
  );
  return { renditions, thumbnails };
}

export async function listContent(filter: ContentFilter) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filter.category) {
    params.push(filter.category);
    conditions.push(`cat.slug = $${params.length}`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`c.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    conditions.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length})`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (filter.page - 1) * filter.limit;

  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM content_items c
     JOIN categories cat ON cat.id = c.category_id
     ${where}`,
    params
  );

  params.push(filter.limit, offset);
  const { rows } = await query(
    `SELECT c.id, c.title, c.slug, c.description, c.status, c.maturity_rating,
            c.duration_seconds, c.created_at, c.updated_at,
            cat.id AS category_id, cat.name AS category_name, cat.slug AS category_slug
     FROM content_items c
     JOIN categories cat ON cat.id = c.category_id
     ${where}
     ORDER BY c.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows,
    pagination: {
      page: filter.page,
      limit: filter.limit,
      total: countRes.rows[0]?.total ?? 0,
    },
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findContentBySlugOrId(slugOrId: string) {
  const isUuid = UUID_REGEX.test(slugOrId);
  const { rows } = await query<{
    id: string;
    title: string;
    slug: string;
    description: string;
    status: string;
    maturity_rating: string;
    duration_seconds: number;
    created_by: string;
    created_at: Date;
    updated_at: Date;
    category_id: string;
    category_name: string;
    category_slug: string;
  }>(
    `SELECT c.id, c.title, c.slug, c.description, c.status, c.maturity_rating,
            c.duration_seconds, c.created_by, c.created_at, c.updated_at,
            cat.id AS category_id, cat.name AS category_name, cat.slug AS category_slug
     FROM content_items c
     JOIN categories cat ON cat.id = c.category_id
     WHERE ${isUuid ? 'c.id = $1' : 'c.slug = $1'}`,
    [slugOrId]
  );
  if (!rows[0]) return null;

  const { rows: assets } = await query(
    `SELECT id, storage_key, mime_type, file_size_bytes, status, created_at
     FROM media_assets
     WHERE content_id = $1
     ORDER BY created_at DESC`,
    [rows[0].id]
  );

  return { ...rows[0], assets };
}

export async function createContent(data: {
  title: string;
  slug: string;
  description: string;
  categoryId: string;
  status: string;
  maturityRating: string;
  durationSeconds: number;
  createdBy: string;
}) {
  const { rows } = await query(
    `INSERT INTO content_items (
       title, slug, description, category_id, status, maturity_rating, duration_seconds, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      data.title,
      data.slug,
      data.description,
      data.categoryId,
      data.status,
      data.maturityRating,
      data.durationSeconds,
      data.createdBy,
    ]
  );
  return rows[0];
}

export async function updateContent(
  id: string,
  data: Partial<{
    title: string;
    slug: string;
    description: string;
    categoryId: string;
    status: string;
    maturityRating: string;
    durationSeconds: number;
  }>
) {
  const fields: string[] = [];
  const params: unknown[] = [];

  const map: Record<string, string> = {
    title: 'title',
    slug: 'slug',
    description: 'description',
    categoryId: 'category_id',
    status: 'status',
    maturityRating: 'maturity_rating',
    durationSeconds: 'duration_seconds',
  };

  for (const [key, col] of Object.entries(map)) {
    const val = data[key as keyof typeof data];
    if (val !== undefined) {
      params.push(val);
      fields.push(`${col} = $${params.length}`);
    }
  }

  if (fields.length === 0) {
    return findContentBySlugOrId(id);
  }

  fields.push('updated_at = NOW()');
  params.push(id);

  const { rows } = await query(
    `UPDATE content_items SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteContent(id: string): Promise<boolean> {
  const { rowCount } = await query('DELETE FROM content_items WHERE id = $1', [id]);
  return (rowCount ?? 0) > 0;
}

export async function completeAssetUploadAndEnqueueJob(input: {
  contentId: string;
  storageKey: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  idempotencyKey: string;
  jobType: string;
}) {
  return withTransaction(async (client: PoolClient) => {
    const existingJobRes = await client.query(
      'SELECT * FROM processing_jobs WHERE idempotency_key = $1',
      [input.idempotencyKey]
    );
    if (existingJobRes.rows[0]) {
      const assetRes = await client.query(
        'SELECT * FROM media_assets WHERE id = $1',
        [existingJobRes.rows[0].asset_id]
      );
      return {
        asset: assetRes.rows[0],
        job: existingJobRes.rows[0],
        deduplicated: true,
      };
    }

    const assetRes = await client.query(
      `INSERT INTO media_assets (
         content_id, storage_key, mime_type, file_size_bytes, checksum_sha256, status
       )
       VALUES ($1, $2, $3, $4, $5, 'uploaded')
       ON CONFLICT (storage_key) DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [
        input.contentId,
        input.storageKey,
        input.mimeType,
        input.fileSizeBytes,
        input.checksumSha256,
      ]
    );
    const asset = assetRes.rows[0];

    const jobRes = await client.query(
      `INSERT INTO processing_jobs (
         asset_id, job_type, status, idempotency_key, payload_json
       )
       VALUES ($1, $2, 'queued', $3, $4::jsonb)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING *`,
      [
        asset.id,
        input.jobType,
        input.idempotencyKey,
        JSON.stringify({
          contentId: input.contentId,
          assetId: asset.id,
          storageKey: input.storageKey,
        }),
      ]
    );

    const job =
      jobRes.rows[0] ??
      (
        await client.query(
          'SELECT * FROM processing_jobs WHERE idempotency_key = $1',
          [input.idempotencyKey]
        )
      ).rows[0];

    return {
      asset,
      job,
      deduplicated: !jobRes.rows[0],
    };
  });
}
