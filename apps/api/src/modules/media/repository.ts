import { query } from '../../config/db';

export async function listProcessingJobs(status?: string, limit = 50) {
  const params: unknown[] = [];
  let where = '';
  if (status) {
    params.push(status);
    where = 'WHERE pj.status = $1';
  }
  params.push(limit);

  const { rows } = await query(
    `SELECT pj.*, ma.content_id, ma.storage_key
     FROM processing_jobs pj
     JOIN media_assets ma ON ma.id = pj.asset_id
     ${where}
     ORDER BY pj.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return rows;
}

export async function retryProcessingJob(id: string) {
  const { rows } = await query(
    `UPDATE processing_jobs
     SET status = 'queued',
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
