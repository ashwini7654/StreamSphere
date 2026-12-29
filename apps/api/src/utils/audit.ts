import { PoolClient } from 'pg';
import { query } from '../config/db';

export interface AuditLogInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  requestId: string;
}

export async function writeAuditLog(
  input: AuditLogInput,
  client?: PoolClient
): Promise<void> {
  const sql = `
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata_json, request_id)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6)
  `;
  const params = [
    input.actorId ?? null,
    input.action,
    input.entityType,
    input.entityId,
    JSON.stringify(input.metadata ?? {}),
    input.requestId,
  ];

  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
}
