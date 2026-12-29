import { query } from '../../config/db';

export async function listProcessingJobs(status?: string, page = 1, limit = 50) {
  const params: unknown[] = [];
  let where = '';
  if (status) {
    params.push(status);
    where = 'WHERE pj.status = $1';
  }
  const offset = (page - 1) * limit;
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT pj.*, ma.content_id, ma.storage_key, c.title AS content_title, c.slug AS content_slug
     FROM processing_jobs pj
     JOIN media_assets ma ON ma.id = pj.asset_id
     JOIN content_items c ON c.id = ma.content_id
     ${where}
     ORDER BY pj.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const { rows: countRows } = await query<{ status: string; cnt: number }>(
    'SELECT status, COUNT(*)::int AS cnt FROM processing_jobs GROUP BY status'
  );
  const summary: Record<string, number> = {
    queued: 0,
    running: 0,
    completed: 0,
    failed: 0,
    dead_letter: 0,
  };
  for (const r of countRows) {
    summary[r.status] = r.cnt;
  }

  return { jobs: rows, summary, page, limit };
}

export async function retryProcessingJob(id: string) {
  const { rows } = await query(
    `UPDATE processing_jobs
     SET status = 'queued',
         attempt_count = 0,
         last_error = NULL,
         updated_at = NOW()
     WHERE id = $1 AND status IN ('failed', 'dead_letter')
     RETURNING *`,
    [id]
  );
  return rows[0] ?? null;
}

export async function findProcessingJobById(id: string) {
  const { rows } = await query('SELECT * FROM processing_jobs WHERE id = $1', [id]);
  return rows[0] ?? null;
}
