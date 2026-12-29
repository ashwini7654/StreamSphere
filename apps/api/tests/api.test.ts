import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeDatabase, query } from '../src/config/db';
import { closeRedis } from '../src/config/redis';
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
    refreshToken: string;
  };
}

describe('StreamSphere Phase 2 API Integration Tests', () => {
  beforeAll(async () => {
    const { rows } = await query(
      `SELECT ma.id AS asset_id, ma.content_id
       FROM media_assets ma
       JOIN content_items c ON c.id = ma.content_id
       WHERE c.status = 'published'
       LIMIT 1`
    );
    expect(rows.length).toBeGreaterThan(0);
    sampleAssetId = rows[0].asset_id;
    sampleContentId = rows[0].content_id;

    const editorAuth = await loginAs('editor@streamsphere.local');
    editorToken = editorAuth.accessToken;
  });

  afterAll(async () => {
    await Promise.all([closeDatabase(), closeRedis()]);
  });

  it('serves /health, /ready, and /api/docs.json', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.headers['x-request-id']).toBeTruthy();

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.checks.postgres).toBe('up');
    expect(ready.body.checks.redis).toBe('up');

    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.1.0');
  });

  it('supports auth register, login, refresh rotation with reuse detection, logout, and RBAC', async () => {
    const email = `test-user-${runId}@streamsphere.local`;
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password: 'TestPassword123!' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('viewer');
    expect(reg.body.accessToken).toBeTruthy();
    expect(reg.body.refreshToken).toBeTruthy();

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);

    // Refresh token rotation
    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(reg.body.refreshToken);

    // Reusing old refresh token must fail
    const reused = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // RBAC: unauthenticated -> 401, viewer -> 403
    const unauth = await request(app)
      .post('/api/v1/content')
      .send({ title: 'Nope' });
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .post('/api/v1/content')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({
        title: 'Unauthorized Video',
        slug: `unauth-${runId}`,
        categoryId: '00000000-0000-0000-0000-000000000000',
      });
    expect(forbidden.status).toBe(403);

    // Logout
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(logout.status).toBe(204);
  });

  it('denies expired subscribers on session creation, signed stream replay, and heartbeat', async () => {
    const email = `expired-check-${runId}@streamsphere.local`;
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password: 'TestPassword123!' });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken;
    const userId = reg.body.user.id;

    // No subscription -> denied
    const deniedStart = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId: sampleAssetId,
        deviceFingerprint: `dev-1-${runId}`,
        deviceName: 'Chrome',
      });
    expect(deniedStart.status).toBe(403);
    expect(deniedStart.body.error.code).toBe('ENTITLEMENT_REQUIRED');

    // Activate subscription via checkout
    const checkout = await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planCode: 'basic' });
    expect(checkout.status).toBe(201);

    // Start playback session -> succeeds
    const started = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId: sampleAssetId,
        deviceFingerprint: `dev-1-${runId}`,
        deviceName: 'Chrome',
      });
    expect(started.status).toBe(201);
    const { sessionId, playbackUrl } = started.body;

    // Stream endpoint succeeds while subscription is active (MP4 + Range + CORP)
    const streamOk = await request(app).get(playbackUrl);
    expect(streamOk.status).toBe(200);
    expect(streamOk.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(streamOk.headers['content-type']).toContain('video/mp4');

    const streamRange = await request(app)
      .get(playbackUrl)
      .set('Range', 'bytes=0-63');
    expect(streamRange.status).toBe(206);
    expect(streamRange.headers['cross-origin-resource-policy']).toBe('cross-origin');

    const streamHls = await request(app).get(`${playbackUrl}&format=hls`);
    expect(streamHls.status).toBe(200);
    const hlsBody = streamHls.text ?? Buffer.from(streamHls.body).toString('utf8');
    expect(hlsBody).toContain('#EXTM3U');

    // Expire subscription via payment webhook
    const expirePayload = JSON.stringify({
      eventId: `evt-expire-${runId}`,
      eventType: 'subscription.expired',
      userId,
    });
    const expireSig = computePaymentWebhookSignature(expirePayload);
    const webhookRes = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', expireSig)
      .set('Content-Type', 'application/json')
      .send(expirePayload);
    expect(webhookRes.status).toBe(200);

    // Replay old signed playback URL -> MUST be denied
    const streamDenied = await request(app).get(playbackUrl);
    expect(streamDenied.status).toBe(403);
    expect(streamDenied.body.error.code).toBe('ENTITLEMENT_REQUIRED');

    // Heartbeat -> MUST be denied
    const hbDenied = await request(app)
      .post(`/api/v1/playback/sessions/${sessionId}/heartbeat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ positionSeconds: 120, durationSeconds: 2400 });
    expect(hbDenied.status).toBe(403);
  });

  it('enforces concurrent device stream limits per plan', async () => {
    const email = `concurrency-${runId}@streamsphere.local`;
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password: 'TestPassword123!' });
    const token = reg.body.accessToken;

    // Basic plan allows 1 concurrent stream
    await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planCode: 'basic' });

    const s1 = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId: sampleAssetId,
        deviceFingerprint: `device-a-${runId}`,
        deviceName: 'Laptop',
      });
    expect(s1.status).toBe(201);

    // 2nd concurrent stream must be rejected with 409
    const s2 = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId: sampleAssetId,
        deviceFingerprint: `device-b-${runId}`,
        deviceName: 'Phone',
      });
    expect(s2.status).toBe(409);
    expect(s2.body.error.code).toBe('MAX_CONCURRENT_STREAMS_REACHED');

    // End 1st session -> 2nd device can now stream
    const del = await request(app)
      .delete(`/api/v1/playback/sessions/${s1.body.sessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const s3 = await request(app)
      .post('/api/v1/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId: sampleAssetId,
        deviceFingerprint: `device-b-${runId}`,
        deviceName: 'Phone',
      });
    expect(s3.status).toBe(201);
  });

  it('deduplicates processing jobs on duplicate idempotency_key', async () => {
    const idempotencyKey = `idem-test-${runId}`;
    const storageKey = `raw/test/video-${runId}.mp4`;

    const first = await request(app)
      .post(`/api/v1/content/${sampleContentId}/assets/complete`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        storageKey,
        mimeType: 'video/mp4',
        fileSizeBytes: 1024000,
        checksumSha256: `sha256-${runId}`,
        idempotencyKey,
      });
    expect(first.status).toBe(201);
    expect(first.body.deduplicated).toBe(false);

    const second = await request(app)
      .post(`/api/v1/content/${sampleContentId}/assets/complete`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        storageKey,
        mimeType: 'video/mp4',
        fileSizeBytes: 1024000,
        checksumSha256: `sha256-${runId}`,
        idempotencyKey,
      });
    expect(second.status).toBe(200);
    expect(second.body.deduplicated).toBe(true);
    expect(second.body.job.id).toBe(first.body.job.id);
  });

  it('rejects invalid payment webhook HMAC and deduplicates replayed events', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `webhook-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const userId = reg.body.user.id;

    const payload = JSON.stringify({
      eventId: `evt-activate-${runId}`,
      eventType: 'subscription.activated',
      userId,
      planCode: 'standard',
    });

    const badSig = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', 'invalid-signature')
      .set('Content-Type', 'application/json')
      .send(payload);
    expect(badSig.status).toBe(401);

    const validSig = computePaymentWebhookSignature(payload);
    const first = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', validSig)
      .set('Content-Type', 'application/json')
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.deduplicated).toBe(false);

    const replay = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', validSig)
      .set('Content-Type', 'application/json')
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.deduplicated).toBe(true);
  });

  it('enforces strict playlist ownership between users', async () => {
    const userA = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `usera-${runId}@streamsphere.local`, password: 'TestPassword123!' });
    const userB = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `userb-${runId}@streamsphere.local`, password: 'TestPassword123!' });

    const created = await request(app)
      .post('/api/v1/playlists')
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .send({ name: 'My Private Queue', isPublic: false });
    expect(created.status).toBe(201);
    const playlistId = created.body.playlist.id;

    const editDenied = await request(app)
      .patch(`/api/v1/playlists/${playlistId}`)
      .set('Authorization', `Bearer ${userB.body.accessToken}`)
      .send({ name: 'Hacked' });
    expect(editDenied.status).toBe(403);

    const readDenied = await request(app)
      .get(`/api/v1/playlists/${playlistId}`)
      .set('Authorization', `Bearer ${userB.body.accessToken}`);
    expect(readDenied.status).toBe(403);
  });
});
