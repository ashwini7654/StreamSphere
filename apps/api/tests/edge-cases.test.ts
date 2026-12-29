import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeDatabase, query } from '../src/config/db';
import { closeRedis } from '../src/config/redis';
import { signPlaybackToken } from '../src/integrations/playbackSigner';
import { computePaymentWebhookSignature } from '../src/integrations/webhookVerifier';

const app = createApp();
const runId = crypto.randomUUID().slice(0, 8);

let sampleAssetId: string;
let sampleContentId: string;
let editorToken: string;

async function loginAs(email: string, password = 'StreamSphereDev!2026') {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  expect(res.status).toBe(200);
  return res.body as {
    user: { id: string; email: string; role: string };
    accessToken: string;
  };
}

describe('StreamSphere Edge Cases & Security Suite', () => {
  beforeAll(async () => {
    const { rows } = await query(
      `SELECT ma.id AS asset_id, ma.content_id
       FROM media_assets ma
       JOIN content_items c ON c.id = ma.content_id
       WHERE c.status = 'published'
       LIMIT 1`
    );
    sampleAssetId = rows[0].asset_id;
    sampleContentId = rows[0].content_id;

    const editor = await loginAs('editor@streamsphere.local');
    editorToken = editor.accessToken;
  });

  afterAll(async () => {
    await Promise.all([closeDatabase(), closeRedis()]);
  });

  it('rejects tampered and expired HMAC playback tokens cleanly', async () => {
    const tampered = await request(app).get(
      `/api/v1/stream/${sampleAssetId}?token=invalid.tamperedsig`
    );
    expect(tampered.status).toBe(401);
    expect(tampered.body.error.code).toBe('INVALID_PLAYBACK_SIGNATURE');

    const expired = signPlaybackToken(
      {
        user_id: crypto.randomUUID(),
        asset_id: sampleAssetId,
        session_id: crypto.randomUUID(),
      },
      -60
    );
    const expiredRes = await request(app).get(
      `/api/v1/stream/${sampleAssetId}?token=${encodeURIComponent(expired.token)}`
    );
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('PLAYBACK_TOKEN_EXPIRED');
  });

  it('prevents race conditions on concurrent stream limits under parallel requests', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `race-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const token = reg.body.accessToken;

    await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planCode: 'basic' });

    const results = await Promise.all([
      request(app)
        .post('/api/v1/playback/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({ assetId: sampleAssetId, deviceFingerprint: `r1-${runId}`, deviceName: 'D1' }),
      request(app)
        .post('/api/v1/playback/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({ assetId: sampleAssetId, deviceFingerprint: `r2-${runId}`, deviceName: 'D2' }),
      request(app)
        .post('/api/v1/playback/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({ assetId: sampleAssetId, deviceFingerprint: `r3-${runId}`, deviceName: 'D3' }),
    ]);

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    expect(created.length).toBe(1);
    expect(conflicts.length).toBe(2);
    expect(conflicts[0].body.error.code).toBe('MAX_CONCURRENT_STREAMS_REACHED');
  });

  it('denies expired subscriber replay of previously issued signed playback URL', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `replay-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const token = reg.body.accessToken;
    const userId = reg.body.user.id;

    await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planCode: 'standard' });

    const sessionRes = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ assetId: sampleAssetId, deviceFingerprint: `rep-${runId}`, deviceName: 'TV' });
    expect(sessionRes.status).toBe(201);

    const expireBody = JSON.stringify({
      eventId: `evt-edge-exp-${runId}`,
      eventType: 'subscription.expired',
      userId,
    });
    await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', computePaymentWebhookSignature(expireBody))
      .set('Content-Type', 'application/json')
      .send(expireBody);

    const replay = await request(app).get(sessionRes.body.playbackUrl);
    expect(replay.status).toBe(403);
    expect(replay.body.error.code).toBe('ENTITLEMENT_REQUIRED');
  });

  it('ensures duplicate idempotency_key creates only a single processing_jobs row', async () => {
    const idemKey = `edge-idem-${runId}`;
    const storageKey = `raw/edge/video-${runId}.mp4`;

    await request(app)
      .post(`/api/v1/content/${sampleContentId}/assets/complete`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        storageKey,
        mimeType: 'video/mp4',
        fileSizeBytes: 500000,
        checksumSha256: `sha256-edge-${runId}`,
        idempotencyKey: idemKey,
      });

    await request(app)
      .post(`/api/v1/content/${sampleContentId}/assets/complete`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        storageKey,
        mimeType: 'video/mp4',
        fileSizeBytes: 500000,
        checksumSha256: `sha256-edge-${runId}`,
        idempotencyKey: idemKey,
      });

    const { rows } = await query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM processing_jobs WHERE idempotency_key = $1',
      [idemKey]
    );
    expect(rows[0].cnt).toBe(1);
  });

  it('rejects invalid upload metadata and syncs watch progress accurately', async () => {
    const badUpload = await request(app)
      .post(`/api/v1/content/${sampleContentId}/assets/complete`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        storageKey: 'raw/bad.mp4',
        fileSizeBytes: -10,
      });
    expect(badUpload.status).toBe(400);
    expect(badUpload.body.error.code).toBe('VALIDATION_ERROR');

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `prog-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const token = reg.body.accessToken;

    await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planCode: 'basic' });

    const sess = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ assetId: sampleAssetId, deviceFingerprint: `p-${runId}`, deviceName: 'Web' });
    expect(sess.status).toBe(201);

    const hb = await request(app)
      .post(`/api/v1/playback/sessions/${sess.body.sessionId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ positionSeconds: 600, durationSeconds: 2400 });
    expect(hb.status).toBe(200);

    const putProg = await request(app)
      .put(`/api/v1/watch-progress/${sampleContentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ positionSeconds: 2300, durationSeconds: 2400 });
    expect(putProg.status).toBe(200);
    expect(putProg.body.progress.completed).toBe(true);
    expect(putProg.body.progress.position_seconds).toBe(2300);
  });

  it('enforces RBAC across catalog, media_ops, and admin endpoints for viewer role', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `rbac-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const viewerToken = reg.body.accessToken;

    const createContent = await request(app)
      .post('/api/v1/content')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        title: 'Blocked',
        slug: `blocked-${runId}`,
        categoryId: '00000000-0000-0000-0000-000000000000',
      });
    expect(createContent.status).toBe(403);

    const listJobs = await request(app)
      .get('/api/v1/processing-jobs')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(listJobs.status).toBe(403);

    const adminSubs = await request(app)
      .get(`/api/v1/admin/users/${reg.body.user.id}/subscriptions`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(adminSubs.status).toBe(403);
  });
});
