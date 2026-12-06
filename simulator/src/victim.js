/**
 * Mock victim: builds a real SOS payload, seals it with the authority's real
 * public key and emits real BLE advertisement frames. Nothing is faked except
 * the radio and the sensors.
 */
import {
  chunkEnvelope,
  deriveVictimId,
  encodeSOSPayload,
  sealSOSPayload,
  toBase64Url,
  toHex,
} from '@sos-bridge/protocol';

const TRIAGE_POOL = [
  ...Array(4).fill('conscious'),
  ...Array(3).fill('injured'),
  ...Array(3).fill('critical'),
];

const BLOOD_POOL = ['unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const CONDITION_POOL = ['diabetes', 'heart', 'asthma', 'hypertension', 'mobility', 'other'];

/**
 * @param {() => number} random
 * @param {number} min
 * @param {number} max
 */
function between(random, min, max) {
  return min + random() * (max - min);
}

/**
 * @param {() => number} random
 * @param {T[]} pool
 * @template T
 */
function pick(random, pool) {
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

/**
 * @param {object} options
 * @param {Uint8Array} options.authorityPublicKey
 * @param {{ lat: number, lng: number, altitudeM: number }} options.position
 * @param {() => number} [options.random]
 * @param {string} [options.triage]
 * @param {number} [options.createdAt]
 */
export async function createMockVictim({
  authorityPublicKey,
  position,
  random = Math.random,
  triage = pick(random, TRIAGE_POOL),
  createdAt,
}) {
  const uuid = globalThis.crypto.randomUUID();
  const victimId = await deriveVictimId(uuid);
  const conditions = [];
  if (random() < 0.45) conditions.push(pick(random, CONDITION_POOL));
  if (random() < 0.15) {
    const second = pick(random, CONDITION_POOL);
    if (!conditions.includes(second)) conditions.push(second);
  }

  const payload = {
    victimId,
    triage,
    bloodType: pick(random, BLOOD_POOL),
    chronicConditions: conditions,
    batteryPct: Math.round(between(random, 4, 98)),
    lat: position.lat,
    lng: position.lng,
    altitudeM: position.altitudeM,
    createdAt: createdAt ?? Date.now(),
  };

  // Encode once so a bug in the codec fails loudly before encryption.
  encodeSOSPayload(payload);
  const envelope = await sealSOSPayload(payload, authorityPublicKey);
  const { frames, packetId } = chunkEnvelope(envelope);

  return {
    victimId,
    victimIdHex: toHex(victimId),
    uuid,
    payload,
    envelope,
    frames,
    toBase64Url: () => toBase64Url(envelope),
    packetId,
    position,
  };
}
