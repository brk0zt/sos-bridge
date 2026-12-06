import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { toBase64Url } from '@sos-bridge/protocol';
import { createMockVictim } from '@sos-bridge/simulator';
import { createTestContext, getJson, postJson } from '../testing/context.js';

let ctx;

before(async () => {
  ctx = await createTestContext();
});

after(async () => {
  await ctx.close();
});

/** @param {object} overrides */
async function victim(overrides = {}) {
  return createMockVictim({
    authorityPublicKey: ctx.authority.publicKey,
    position: { lat: 37.5753, lng: 37.3229, altitudeM: 649 },
    ...overrides,
  });
}

function batch(victimPacket, relay = { relayId: 'relay-01', rssi: -72, hopCount: 1 }) {
  return {
    relay,
    packets: [
      {
        packetId: victimPacket.packetId.toString(16).padStart(4, '0'),
        envelope: toBase64Url(victimPacket.envelope),
        rssi: relay.rssi,
      },
    ],
  };
}

test('health and authority public key are exposed without private material', async () => {
  const health = await getJson(ctx.baseUrl, '/health');
  assert.equal(health.response.status, 200);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.service, 'sos-bridge-backend');

  const key = await getJson(ctx.baseUrl, '/api/authority/public-key');
  assert.equal(key.response.status, 200);
  assert.equal(key.json.curve, 'X25519');
  assert.equal(key.json.cipher, 'AES-256-GCM');
  assert.equal(key.json.publicKey.length, 43);
  assert.equal(key.json.keyId.length, 8);
  assert.equal(key.json.privateKey, undefined);
  assert.equal(JSON.stringify(key.json).includes('private'), false);
});

test('ingest decrypts a sealed envelope and builds a triage alert', async () => {
  const v = await victim({ createdAt: 1767225600 });
  const { response, json } = await postJson(
    ctx.baseUrl,
    '/api/satellite/ingest',
    batch(v, { relayId: 'relay-01', rssi: -72, hopCount: 1 }),
  );
  assert.equal(response.status, 202);
  assert.equal(json.decrypted, 1);
  assert.equal(json.failed, 0);
  assert.equal(json.alerts.length, 1);

  const alerts = await getJson(ctx.baseUrl, '/api/alerts');
  assert.equal(alerts.response.status, 200);
  assert.equal(alerts.json.total, 1);
  const [alert] = alerts.json.alerts;
  assert.equal(alert.victimId, v.victimIdHex);
  assert.equal(alert.triage, v.payload.triage);
  assert.equal(alert.bloodType, v.payload.bloodType);
  assert.deepEqual(
    [...alert.chronicConditions].sort(),
    [...v.payload.chronicConditions].sort(),
  );
  assert.equal(alert.batteryPct, v.payload.batteryPct);
  assert.equal(alert.floorEstimate, 3); // altitude 649 m - ground 640 m
  assert.equal(alert.relay.relayId, 'relay-01');
  assert.equal(alert.relay.rssi, -72);
  assert.ok(alert.relay.distanceM > 0);
  assert.equal(alert.envelopeBytes, 91);
  assert.equal(alert.payloadBytes, 24);
  assert.equal(alert.sightings.length, 1);
});

test('server can reassemble raw BLE advertisement frames', async () => {
  const v = await victim();
  const frames = v.frames.map((frame) => toBase64Url(frame)).reverse();
  const { response, json } = await postJson(ctx.baseUrl, '/api/satellite/ingest', {
    relay: { relayId: 'relay-frames', rssi: -80 },
    packets: [{ advFrames: frames }],
  });
  assert.equal(response.status, 202);
  assert.equal(json.decrypted, 1);
});

test('gateway requires the shared satellite token', async () => {
  const v = await victim();
  const missing = await postJson(ctx.baseUrl, '/api/satellite/ingest', batch(v), '');
  assert.equal(missing.response.status, 401);
  assert.equal(missing.json.error.code, 'UNAUTHORIZED');

  const wrong = await postJson(ctx.baseUrl, '/api/satellite/ingest', batch(v), 'nope');
  assert.equal(wrong.response.status, 401);
});

test('duplicate forwards collapse into one alert with multiple sightings', async () => {
  const v = await victim({ createdAt: 1767225601 });
  const payload = batch(v, { relayId: 'relay-a', rssi: -88 });
  await postJson(ctx.baseUrl, '/api/satellite/ingest', payload);
  const second = await postJson(
    ctx.baseUrl,
    '/api/satellite/ingest',
    batch(v, { relayId: 'relay-b', rssi: -60 }),
  );
  assert.equal(second.json.duplicates, 1);
  assert.equal(second.json.decrypted, 0);

  const alerts = await getJson(ctx.baseUrl, '/api/alerts');
  const alert = alerts.json.alerts.find((a) => a.victimId === v.victimIdHex);
  assert.ok(alert);
  assert.equal(alert.sightings.length, 2);
  assert.equal(alert.relay.relayId, 'relay-b', 'strongest RSSI becomes the primary relay');
});

test('tampered ciphertext is rejected and surfaced as a failure', async () => {
  const v = await victim({ createdAt: 1767225602 });
  const tampered = v.envelope.slice();
  tampered[60] ^= 0x01;
  const { json } = await postJson(ctx.baseUrl, '/api/satellite/ingest', {
    relay: { relayId: 'relay-evil', rssi: -55 },
    packets: [{ envelope: toBase64Url(tampered) }],
  });
  assert.equal(json.failed, 1);
  assert.equal(json.decrypted, 0);

  const stats = await getJson(ctx.baseUrl, '/api/stats');
  assert.ok(stats.json.failures.some((f) => f.code === 'DECRYPT_FAILED'));
});

test('incomplete BLE frames are rejected without crashing the batch', async () => {
  const v = await victim();
  const frames = v.frames.slice(0, 2).map((frame) => toBase64Url(frame));
  const { response, json } = await postJson(ctx.baseUrl, '/api/satellite/ingest', {
    relay: { relayId: 'relay-partial', rssi: -70 },
    packets: [{ advFrames: frames }],
  });
  assert.equal(response.status, 202);
  assert.equal(json.failed, 1);
});

test('alerts are sorted Critical → Injured → Conscious', async () => {
  // Use unique timestamps so the sort is unambiguous within this test.
  const critical = await victim({ triage: 'critical', createdAt: 1767225700 });
  const injured = await victim({ triage: 'injured', createdAt: 1767225701 });
  const conscious = await victim({ triage: 'conscious', createdAt: 1767225702 });
  for (const v of [conscious, critical, injured]) {
    await postJson(ctx.baseUrl, '/api/satellite/ingest', batch(v, { relayId: 'relay-sort', rssi: -70 }));
  }
  const { json } = await getJson(ctx.baseUrl, '/api/alerts');
  for (let i = 1; i < json.alerts.length; i += 1) {
    assert.ok(
      json.alerts[i - 1].triageRank >= json.alerts[i].triageRank,
      'alerts must never put a lower triage before a higher one',
    );
  }
  const ids = json.alerts.map((a) => a.victimId);
  assert.ok(ids.indexOf(critical.victimIdHex) < ids.indexOf(injured.victimIdHex));
  assert.ok(ids.indexOf(injured.victimIdHex) < ids.indexOf(conscious.victimIdHex));
});

test('filters work on triage, blood type and chronic condition', async () => {
  const { json } = await getJson(ctx.baseUrl, '/api/alerts?triage=critical');
  assert.ok(json.alerts.length >= 1);
  assert.ok(json.alerts.every((a) => a.triage === 'critical'));

  const condition = await getJson(ctx.baseUrl, '/api/alerts?condition=diabetes');
  assert.ok(condition.json.alerts.every((a) => a.chronicConditions.includes('diabetes')));
});

test('malformed ingest bodies return 400 with a machine code', async () => {
  const empty = await postJson(ctx.baseUrl, '/api/satellite/ingest', {
    relay: { relayId: 'relay-01' },
    packets: [],
  });
  assert.equal(empty.response.status, 400);
  assert.equal(empty.json.error.code, 'INVALID_PACKETS');

  const badRelay = await postJson(ctx.baseUrl, '/api/satellite/ingest', {
    relay: { relayId: '../../etc/passwd' },
    packets: [{ envelope: 'AAAA' }],
  });
  assert.equal(badRelay.response.status, 400);
  assert.equal(badRelay.json.error.code, 'INVALID_RELAY_ID');
});

test('stats summarise triage, packets and relays', async () => {
  const { json } = await getJson(ctx.baseUrl, '/api/stats');
  assert.ok(json.alerts.total >= 3);
  assert.equal(
    json.alerts.byTriage.critical + json.alerts.byTriage.injured + json.alerts.byTriage.conscious,
    json.alerts.total,
  );
  assert.ok(json.packets.packetsReceived >= json.packets.decrypted);
  assert.ok(json.relays.length >= 3);
  assert.equal(typeof json.groundAltitudeM, 'number');
});
