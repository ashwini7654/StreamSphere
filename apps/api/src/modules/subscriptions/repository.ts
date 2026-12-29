import { PoolClient } from 'pg';
import { query, withTransaction } from '../../config/db';

export async function listPlans() {
  const { rows } = await query(
    'SELECT id, code, name, price_cents, max_concurrent_streams, billing_interval FROM plans ORDER BY price_cents ASC'
  );
  return rows;
}

export async function findPlanByCode(code: string) {
  const { rows } = await query('SELECT * FROM plans WHERE code = $1', [code]);
  return rows[0] ?? null;
}

export async function listUserSubscriptions(userId: string) {
  const { rows } = await query(
    `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.max_concurrent_streams
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC`,
    [userId]
  );
  return rows;
}

export async function getActiveSubscription(userId: string) {
  const { rows } = await query(
    `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.max_concurrent_streams
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1
       AND s.status = 'active'
       AND s.current_period_end > NOW()
     ORDER BY s.current_period_end DESC
     LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function listUserEntitlements(userId: string) {
  const { rows } = await query(
    `SELECT e.*, c.title AS content_title, c.slug AS content_slug, p.code AS plan_code
     FROM entitlements e
     LEFT JOIN content_items c ON c.id = e.content_id
     LEFT JOIN plans p ON p.id = e.plan_id
     WHERE e.user_id = $1
       AND (e.expires_at IS NULL OR e.expires_at > NOW())
     ORDER BY e.created_at DESC`,
    [userId]
  );
  return rows;
}

export async function activateSubscriptionCheckout(
  userId: string,
  planId: string,
  billingInterval: string
) {
  return withTransaction(async (client: PoolClient) => {
    // Cancel any existing active subscriptions for clean single-active-plan state
    await client.query(
      `UPDATE subscriptions
       SET status = 'canceled', updated_at = NOW()
       WHERE user_id = $1 AND status = 'active'`,
      [userId]
    );

    const days = billingInterval === 'yearly' ? 365 : 30;
    const { rows } = await client.query(
      `INSERT INTO subscriptions (
         user_id, plan_id, status, current_period_start, current_period_end
       )
       VALUES ($1, $2, 'active', NOW(), NOW() + ($3 || ' days')::interval)
       RETURNING *`,
      [userId, planId, days]
    );
    return rows[0];
  });
}

export async function grantEntitlement(input: {
  userId: string;
  contentId?: string;
  planId?: string;
  source: string;
  expiresAt?: string;
}) {
  const { rows } = await query(
    `INSERT INTO entitlements (user_id, content_id, plan_id, source, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      input.userId,
      input.contentId ?? null,
      input.planId ?? null,
      input.source,
      input.expiresAt ?? null,
    ]
  );
  return rows[0];
}

export async function updateSubscriptionStatus(
  id: string,
  status: string,
  currentPeriodEnd?: string,
  planId?: string
) {
  const { rows } = await query(
    `UPDATE subscriptions
     SET status = $2,
         plan_id = COALESCE($4::uuid, plan_id),
         current_period_end = COALESCE($3::timestamptz, current_period_end),
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, status, currentPeriodEnd ?? null, planId ?? null]
  );
  return rows[0] ?? null;
}

export async function listAdminUsers(search?: string, page = 1, limit = 20) {
  const params: unknown[] = [];
  let where = '';
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    where = 'WHERE u.email ILIKE $1';
  }
  const offset = (page - 1) * limit;
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT u.id, u.email, u.status, u.created_at, r.name AS role,
            sub.id AS subscription_id, sub.status AS subscription_status,
            sub.current_period_end, p.code AS plan_code, p.name AS plan_name
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN LATERAL (
       SELECT s.id, s.status, s.current_period_end, s.plan_id
       FROM subscriptions s
       WHERE s.user_id = u.id
       ORDER BY s.created_at DESC
       LIMIT 1
     ) sub ON TRUE
     LEFT JOIN plans p ON p.id = sub.plan_id
     ${where}
     ORDER BY u.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return rows;
}

export async function deleteEntitlement(id: string): Promise<boolean> {
  const { rowCount } = await query('DELETE FROM entitlements WHERE id = $1', [id]);
  return (rowCount ?? 0) > 0;
}

export async function listRecentAuditLogs(limit = 30) {
  const { rows } = await query(
    `SELECT a.id, a.actor_id, u.email AS actor_email, a.action, a.entity_type,
            a.entity_id, a.metadata_json, a.request_id, a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}
