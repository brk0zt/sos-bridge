import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkEnvelope,
  generateAuthorityKeyPair,
  openSOSEnvelope,
} from '@sos-bridge/protocol';
import { MockRelay, createMockVictim, runScenario } from '../src/index.js';

test('a relay reassembles an encrypted SOS without reading it', async () => {
  const authority = generateAuthorityKeyPair();
  const victim = await createMockVictim({
    authorityPublicKey: authority.publicKey,
    position: { lat: 37.5753, lng: 37.3229, altitudeM: 649 },
  });
  const relay = new MockRelay({
    relayId: 'relay-test',
    position: { lat: 37.5753, lng: 37.3229 },
    random: () => 0.5,
  });

  const result = relay.hear(victim, 8);
  assert.equal(result.heard, true);
  assert.equal(result.completed, 1);
  assert.equal(relay.queue.length, 1);

  const [sighting] = relay.drain();
  const plaintext = await openSOSEnvelope(sighting.envelope, authority.privateKey);
  assert.equal(plaintext.victimIdHex, victim.victimIdHex);
  assert.equal(plaintext.triage, victim.payload.triage);
});

test('relays out of range hear nothing', async () => {
  const authority = generateAuthorityKeyPair();
  const victim = await createMockVictim({
    authorityPublicKey: authority.publicKey,
    position: { lat: 37.5753, lng: 37.3229, altitudeM: 0 },
  });
  const relay = new MockRelay({ relayId: 'far', position: { lat: 37.8, lng: 37.6 } });
  const result = relay.hear(victim, 500);
  assert.equal(result.heard, false);
  assert.equal(relay.queue.length, 0);
});

test('scenario generates, forwards and decrypts alerts end to end', async () => {
  const authority = generateAuthorityKeyPair();
  const batches = [];
  const events = [];

  const summary = await runScenario({
    authorityPublicKey: authority.publicKey,
    victimCount: 8,
    relayCount: 3,
    durationMs: 0,
    connectivityDelayMs: 0,
    groundAltitudeM: 640,
    onEvent: (event) => events.push(event.type),
    ingest: async (batch) => {
      batches.push(batch);
      return { decrypted: batch.packets.length, duplicates: 0, failed: 0 };
    },
  });

  assert.equal(summary.victims, 8);
  assert.equal(summary.packetsGenerated, 8);
  assert.ok(summary.packetsForwarded > 0);
  assert.ok(batches.length > 0);
  assert.equal(events[0], 'simulation.started');
  assert.equal(events.at(-1), 'simulation.completed');
  assert.equal(events.filter((event) => event === 'relay.flush').length, summary.batches);
  assert.equal(summary.alertsCreated, summary.packetsForwarded);

  const first = batches[0];
  assert.match(first.relay.relayId, /^relay-\d{2}$/);
  assert.equal(first.relay.connectivity, 'satellite');
  assert.ok(first.packets[0].envelope.length > 40);
  assert.ok(first.packets[0].rssi < 0);

  // The forwarded envelope really decrypts; relays never saw the plaintext.
  const { fromBase64Url } = await import('@sos-bridge/protocol');
  const decoded = await openSOSEnvelope(
    fromBase64Url(first.packets[0].envelope),
    authority.privateKey,
  );
  assert.equal(decoded.version, 1);
});

test('chunker and reassembler disagree only when packet loss occurs', async () => {
  const authority = generateAuthorityKeyPair();
  const victim = await createMockVictim({
    authorityPublicKey: authority.publicKey,
    position: { lat: 37.5753, lng: 37.3229, altitudeM: 0 },
  });
  const { frames } = chunkEnvelope(victim.envelope);
  assert.equal(frames.length, 6);
  const relay = new MockRelay({ relayId: 'lossy', position: { lat: 0, lng: 0 } });
  const result = relay.hear({ ...victim, frames: frames.slice(0, 3) }, 5);
  assert.equal(result.completed, 0);
  assert.equal(relay.queue.length, 0);
  assert.equal(relay.reassembler.pendingCount, 1);
});
