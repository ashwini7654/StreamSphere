import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeDatabase, query } from '../src/config/db';
import { closeRedis } from '../src/config/redis';

const app = createApp();

let adminToken: string;
let viewerToken: string;
let sampleContentId: string;
let viewerUserId: string;

async function loginAs(email: string, password = 'StreamSphereDev!2026') {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  expect(res.status).toBe(200);
  return res.body as { user: { id: string }; accessToken: string };
}

describe('Admin & Staff End-to-End APIs', () => {
  beforeAll(async () => {
    const admin = await loginAs('admin@streamsphere.local');
    adminToken = admin.accessToken;

    const viewer = await loginAs('viewer@streamsphere.local');
    viewerToken = viewer.accessToken;
    viewerUserId = viewer.user.id;

    const { rows } = await query('SELECT id FROM content_items LIMIT 1');
    sampleContentId = rows[0].id;
  });

  afterAll(async () => {
    await Promise.all([closeDatabase(), closeRedis()]);
  });

  it('lists categories, content assets, and renditions for staff', async () => {
    const cats = await request(app).get('/api/v1/categories');
    expect(cats.status).toBe(200);
    expect(cats.body.categories.length).toBeGreaterThanOrEqual(3);

    const assets = await request(app)
      .get(`/api/v1/content/${sampleContentId}/assets`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(assets.status).toBe(200);
    expect(Array.isArray(assets.body.assets)).toBe(true);

    const renditions = await request(app)
      .get(`/api/v1/content/${sampleContentId}/renditions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(renditions.status).toBe(200);
    expect(Array.isArray(renditions.body.renditions)).toBe(true);
    expect(Array.isArray(renditions.body.thumbnails)).toBe(true);

    const denied = await request(app)
      .get(`/api/v1/content/${sampleContentId}/renditions`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(denied.status).toBe(403);
  });

  it('allows admin to search users, grant/revoke entitlements, and inspect audit logs', async () => {
    const users = await request(app)
      .get('/api/v1/admin/users?search=viewer@')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(users.status).toBe(200);
    expect(users.body.users.some((u: { email: string }) => u.email === 'viewer@streamsphere.local')).toBe(true);

    const granted = await request(app)
      .post(`/api/v1/admin/users/${viewerUserId}/entitlements`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ contentId: sampleContentId, source: 'manual' });
    expect(granted.status).toBe(201);
    const entId = granted.body.entitlement.id;

    const listEnts = await request(app)
      .get(`/api/v1/admin/users/${viewerUserId}/entitlements`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listEnts.status).toBe(200);
    expect(listEnts.body.entitlements.some((e: { id: string }) => e.id === entId)).toBe(true);

    const revoked = await request(app)
      .delete(`/api/v1/admin/entitlements/${entId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revoked.status).toBe(204);

    const logs = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.logs.length).toBeGreaterThan(0);

    const viewerDenied = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerDenied.status).toBe(403);
  });
});
