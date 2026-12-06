import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext, getJson, postJson } from '../testing/context.js';

let ctx;

before(async () => {
  ctx = await createTestContext();
});

after(async () => {
  await ctx.close();
});

test('simulate earthquake runs the real BLE → relay → satellite path', async () => {
  const { response, json } = await postJson(
    ctx.baseUrl,
    '/api/simulate',
    { victimCount: 6, relayCount: 2, durationMs: 0, connectivityDelayMs: 0 },
    null,
  );
  assert.equal(response.status, 200);
  assert.equal(json.ok, true);
  assert.equal(json.summary.victims, 6);
  assert.equal(json.summary.relays, 2);
  assert.equal(json.summary.packetsGenerated, 6);
  assert.ok(json.summary.packetsForwarded > 0);

  const stats = await getJson(ctx.baseUrl, '/api/stats');
  assert.ok(stats.json.alerts.total > 0);
  assert.ok(stats.json.relays.length >= 1);
  assert.equal(stats.json.packets.failed, 0);
  assert.ok(stats.json.alerts.byTriage.critical >= 0);
  assert.equal(stats.json.simulation.running, false);
  assert.ok(stats.json.simulation.lastSummary);
});

test('simulate validates its bounds', async () => {
  const { response, json } = await postJson(
    ctx.baseUrl,
    '/api/simulate',
    { victimCount: 9999, relayCount: 1 },
    null,
  );
  assert.equal(response.status, 400);
  assert.equal(json.error.code, 'INVALID_SIMULATION');
});

test('demo reset clears alerts but keeps the authority identity', async () => {
  const before = await getJson(ctx.baseUrl, '/api/stats');
  assert.ok(before.json.alerts.total > 0);

  const reset = await postJson(ctx.baseUrl, '/api/admin/reset', {}, null);
  assert.equal(reset.response.status, 200);
  assert.equal(reset.json.ok, true);

  const afterReset = await getJson(ctx.baseUrl, '/api/stats');
  assert.equal(afterReset.json.alerts.total, 0);
  assert.equal(afterReset.json.packets.decrypted, 0);

  const key = await getJson(ctx.baseUrl, '/api/authority/public-key');
  assert.equal(key.json.keyId, ctx.authority.keyId);
});
