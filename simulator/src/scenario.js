/**
 * Scenario driver: creates mock victims, broadcasts their BLE frames, lets
 * mock relays collect them while "offline", then flushes every relay queue to
 * the satellite gateway. Used by POST /api/simulate and the CLI.
 */
import { haversineMeters, toBase64Url } from '@sos-bridge/protocol';
import { createMockVictim } from './victim.js';
import { MockRelay } from './relay.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {() => number} random */
function jitter(random, metres) {
  const angle = random() * Math.PI * 2;
  const radius = Math.sqrt(random()) * metres;
  const latDelta = (radius * Math.cos(angle)) / 111_320;
  const lngDelta = (radius * Math.sin(angle)) / (111_320 * Math.cos((37.57 * Math.PI) / 180));
  return { latDelta, lngDelta };
}

/**
 * @typedef {object} ScenarioOptions
 * @property {Uint8Array} authorityPublicKey
 * @property {number} [victimCount]
 * @property {number} [relayCount]
 * @property {number} [durationMs] Time over which victims appear.
 * @property {number} [connectivityDelayMs] How long relays stay offline.
 * @property {{ lat: number, lng: number }} [center]
 * @property {number} [groundAltitudeM]
 * @property {number} [seed]
 * @property {() => number} [random]
 * @property {(event: { type: string, data?: unknown }) => void} [onEvent]
 * @property {(batch: { relay: object, packets: object[] }) => Promise<object>} [ingest]
 * @property {(victim: object) => void} [onVictim]
 */

/**
 * @param {ScenarioOptions} options
 * @returns {Promise<object>}
 */
export async function runScenario(options) {
  const {
    authorityPublicKey,
    victimCount = 10,
    relayCount = 3,
    durationMs = 2500,
    connectivityDelayMs = 900,
    center = { lat: 37.5753, lng: 37.3229 },
    groundAltitudeM = 0,
    random = Math.random,
    onEvent = () => {},
    ingest = async () => ({}),
    onVictim = () => {},
  } = options;

  if (!(authorityPublicKey instanceof Uint8Array) || authorityPublicKey.length !== 32) {
    throw new Error('runScenario requires a 32-byte authority public key');
  }

  const startedAt = Date.now();
  onEvent({ type: 'simulation.started', data: { victimCount, relayCount } });

  /** @type {MockRelay[]} */
  const relays = Array.from({ length: relayCount }, (_, index) => {
    const { latDelta, lngDelta } = jitter(random, 70);
    return new MockRelay({
      relayId: `relay-${String(index + 1).padStart(2, '0')}`,
      position: { lat: center.lat + latDelta, lng: center.lng + lngDelta },
      random,
    });
  });

  let packetsGenerated = 0;
  const perRelay = new Map(relays.map((relay) => [relay.relayId, 0]));

  const step = victimCount > 0 ? Math.max(0, durationMs / victimCount) : 0;

  for (let index = 0; index < victimCount; index += 1) {
    const { latDelta, lngDelta } = jitter(random, 120);
    const floor = Math.floor(random() * 10) - 2; // -2 .. 7
    const position = {
      lat: center.lat + latDelta,
      lng: center.lng + lngDelta,
      altitudeM: groundAltitudeM + floor * 3 + (random() - 0.5) * 0.6,
    };

    const victim = await createMockVictim({ authorityPublicKey, position, random });
    packetsGenerated += 1;
    onVictim(victim);

    for (const relay of relays) {
      const distance = haversineMeters(victim.position, relay.position);
      const result = relay.hear(victim, distance);
      if (result.completed > 0) {
        perRelay.set(relay.relayId, perRelay.get(relay.relayId) + result.completed);
      }
    }

    if (step > 0) await sleep(step);
  }

  // Relays are offline while cellular/satellite coverage is down.
  if (connectivityDelayMs > 0) await sleep(connectivityDelayMs);

  let packetsForwarded = 0;
  let batches = 0;
  let alertsCreated = 0;
  let duplicates = 0;
  let failed = 0;

  for (const relay of relays) {
    const sightings = relay.drain();
    if (sightings.length === 0) continue;

    const packets = sightings.map((sighting) => ({
      packetId: sighting.packetId.toString(16).padStart(4, '0'),
      envelope: toBase64Url(sighting.envelope),
      rssi: sighting.rssi,
      distanceM: sighting.distanceM,
      receivedAt: new Date(sighting.heardAt).toISOString(),
      frames: sighting.frames,
    }));

    const relayMeta = {
      relayId: relay.relayId,
      rssi: Math.max(...sightings.map((s) => s.rssi)),
      hopCount: 1,
      connectivity: 'satellite',
      position: relay.position,
      receivedAt: new Date(Math.min(...sightings.map((s) => s.heardAt))).toISOString(),
      forwardedAt: new Date().toISOString(),
    };

    batches += 1;
    packetsForwarded += packets.length;
    onEvent({
      type: 'relay.flush',
      data: { relayId: relay.relayId, packets: packets.length },
    });

    const response = await ingest({ relay: relayMeta, packets });
    alertsCreated += response?.decrypted ?? 0;
    duplicates += response?.duplicates ?? 0;
    failed += response?.failed ?? 0;
  }

  const summary = {
    startedAt: new Date(startedAt).toISOString(),
    finishedAt: new Date().toISOString(),
    elapsedMs: Date.now() - startedAt,
    victims: victimCount,
    relays: relayCount,
    packetsGenerated,
    packetsForwarded,
    batches,
    alertsCreated,
    duplicates,
    failed,
    perRelay: Object.fromEntries(perRelay),
  };

  onEvent({ type: 'simulation.completed', data: summary });
  return summary;
}
