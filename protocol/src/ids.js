/**
 * Victim identity helpers.
 *
 * The raw device UUID never leaves the phone. Only the first 6 bytes of
 * SHA-256(uuid) are transmitted, which is enough to correlate repeats at demo
 * scale while keeping the identifier unlinkable to the device outside the
 * authority dataset (see docs/PROTOCOL.md for the limitations).
 */
import { SIZES } from './constants.js';
import { ProtocolError } from './errors.js';
import { sha256, toHex, fromHex, utf8 } from './bytes.js';

/**
 * Derive the 6-byte short victim id from a device UUID (or any string/nonce).
 * @param {string | Uint8Array} uuid
 * @returns {Promise<Uint8Array>}
 */
export async function deriveVictimId(uuid) {
  const input = typeof uuid === 'string' ? utf8(uuid) : uuid;
  if (!(input instanceof Uint8Array) || input.length === 0) {
    throw new ProtocolError('INVALID_VICTIM_ID', 'UUID must be a non-empty string or bytes');
  }
  const digest = await sha256(input);
  return digest.slice(0, SIZES.victimId);
}

/**
 * Accept a Uint8Array, a 12-char hex string, or nothing and return 6 bytes.
 * @param {Uint8Array | string} value
 * @returns {Uint8Array}
 */
export function normalizeVictimId(value) {
  if (value instanceof Uint8Array && value.length === SIZES.victimId) return value;
  if (typeof value === 'string') {
    const bytes = fromHex(value);
    if (bytes.length === SIZES.victimId) return bytes;
  }
  throw new ProtocolError(
    'INVALID_VICTIM_ID',
    `Victim id must be ${SIZES.victimId} bytes or ${SIZES.victimId * 2} hex chars`,
  );
}

/** @param {Uint8Array} victimId */
export function victimIdToHex(victimId) {
  return toHex(normalizeVictimId(victimId));
}

/** Human-friendly grouping, e.g. `a1b2-c3d4-e5f6`. @param {string} hex */
export function formatVictimCode(hex) {
  return hex.replace(/(.{4})(?=.)/g, '$1-');
}

/** First four bytes of the victim id, sent in the clear for dedupe/routing. */
export function victimTagOf(victimId) {
  return normalizeVictimId(victimId).slice(0, SIZES.victimTag);
}
