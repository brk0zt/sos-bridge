/**
 * Compact 24-byte SOS + triage payload codec.
 *
 * Layout (little-endian), see docs/PROTOCOL.md:
 *   0      u8   version
 *   1..6   6B   short victim id (SHA-256(uuid) truncated)
 *   7      u8   triage[0..1] | bloodType[2..5] | flags[6..7]
 *   8      u8   chronic condition bitmask
 *   9      u8   battery percent (0xff = unknown)
 *   10..13 i32  latitude  * 1e7
 *   14..17 i32  longitude * 1e7
 *   18..19 i16  barometric altitude, metres
 *   20..23 u32  createdAt, unix seconds
 */
import {
  BATTERY_UNKNOWN,
  BLOOD_TYPES,
  BLOOD_TYPE_CODES,
  CHRONIC_BY_KEY,
  CHRONIC_CONDITIONS,
  FLAG_HAS_ALTITUDE,
  FLAG_HAS_GPS,
  PROTOCOL_VERSION,
  SIZES,
  TRIAGE_META,
  TRIAGE_NAMES,
} from './constants.js';
import { ProtocolError } from './errors.js';
import { normalizeVictimId, victimIdToHex } from './ids.js';

const LAT_MIN = -90;
const LAT_MAX = 90;
const LNG_MIN = -180;
const LNG_MAX = 180;
const ALT_MIN = -500;
const ALT_MAX = 9000;

/**
 * @typedef {object} SOSPayloadInput
 * @property {Uint8Array | string} victimId 6-byte id or 12-char hex.
 * @property {'conscious'|'injured'|'critical'|0|1|2} triage
 * @property {'unknown'|'A+'|'A-'|'B+'|'B-'|'AB+'|'AB-'|'O+'|'O-'|number} [bloodType]
 * @property {string[]} [chronicConditions] Keys from CHRONIC_CONDITIONS.
 * @property {number} [chronicMask] Pre-computed mask (overrides the array).
 * @property {number|null} [batteryPct] 0-100, null for unknown.
 * @property {number|null} [lat]
 * @property {number|null} [lng]
 * @property {number|null} [altitudeM]
 * @property {Date|number|null} [createdAt] Date, unix seconds, or unix ms.
 */

/**
 * @typedef {object} DecodedSOSPayload
 * @property {number} version
 * @property {Uint8Array} victimId
 * @property {string} victimIdHex
 * @property {'conscious'|'injured'|'critical'} triage
 * @property {number} triageRank
 * @property {string} bloodType
 * @property {number} bloodTypeCode
 * @property {number} chronicMask
 * @property {string[]} chronicConditions
 * @property {number|null} batteryPct
 * @property {number|null} lat
 * @property {number|null} lng
 * @property {number|null} altitudeM
 * @property {boolean} hasGps
 * @property {boolean} hasAltitude
 * @property {number} createdAtEpoch Unix seconds.
 * @property {string} createdAt ISO-8601.
 */

/**
 * @param {string[]} conditions
 * @returns {number}
 */
export function conditionsToMask(conditions) {
  let mask = 0;
  for (const key of conditions) {
    const condition = CHRONIC_BY_KEY[key];
    if (!condition) {
      throw new ProtocolError('INVALID_CONDITION', `Unknown chronic condition: ${key}`);
    }
    mask |= 1 << condition.bit;
  }
  return mask;
}

/**
 * @param {number} mask
 * @returns {string[]}
 */
export function maskToConditions(mask) {
  return CHRONIC_CONDITIONS.filter((c) => (mask & (1 << c.bit)) !== 0).map((c) => c.key);
}

/**
 * @param {'conscious'|'injured'|'critical'|number} triage
 * @returns {number}
 */
function triageCode(triage) {
  if (typeof triage === 'string') {
    const meta = TRIAGE_META[triage];
    if (!meta) throw new ProtocolError('INVALID_TRIAGE', `Unknown triage status: ${triage}`);
    return meta.code;
  }
  if (Number.isInteger(triage) && triage >= 0 && triage <= 2) return triage;
  throw new ProtocolError('INVALID_TRIAGE', 'Triage must be conscious, injured or critical');
}

/**
 * @param {'unknown'|'A+'|'A-'|'B+'|'B-'|'AB+'|'AB-'|'O+'|'O-'|number} bloodType
 * @returns {number}
 */
function bloodCode(bloodType) {
  if (bloodType === undefined || bloodType === null) return 0;
  if (typeof bloodType === 'number') {
    if (Number.isInteger(bloodType) && bloodType >= 0 && bloodType < BLOOD_TYPES.length) {
      return bloodType;
    }
    throw new ProtocolError('INVALID_BLOOD_TYPE', `Blood type code out of range: ${bloodType}`);
  }
  const code = BLOOD_TYPE_CODES[bloodType];
  if (code === undefined) {
    throw new ProtocolError('INVALID_BLOOD_TYPE', `Unknown blood type: ${bloodType}`);
  }
  return code;
}

/** @param {unknown} value */
function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * @param {Date|number|null|undefined} value
 * @returns {number} unix seconds
 */
function createdAtSeconds(value) {
  if (value === undefined || value === null) return Math.floor(Date.now() / 1000);
  const ms = value instanceof Date ? value.getTime() : value < 1e12 ? value * 1000 : value;
  if (!Number.isFinite(ms) || ms <= 0) {
    throw new ProtocolError('INVALID_TIMESTAMP', 'createdAt must be a valid date');
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds > 0xffffffff) {
    throw new ProtocolError('INVALID_TIMESTAMP', 'createdAt does not fit in uint32');
  }
  return seconds;
}

/**
 * Encode an SOS payload into exactly 24 bytes.
 * @param {SOSPayloadInput} input
 * @returns {Uint8Array}
 */
export function encodeSOSPayload(input) {
  if (!input || typeof input !== 'object') {
    throw new ProtocolError('INVALID_PAYLOAD', 'Payload input must be an object');
  }
  const victimId = normalizeVictimId(input.victimId);
  const triage = triageCode(input.triage);
  const blood = bloodCode(input.bloodType);

  let chronicMask;
  if (input.chronicMask !== undefined) {
    if (!Number.isInteger(input.chronicMask) || input.chronicMask < 0 || input.chronicMask > 0xff) {
      throw new ProtocolError('INVALID_CONDITIONS', 'chronicMask must be a uint8');
    }
    chronicMask = input.chronicMask;
  } else {
    chronicMask = conditionsToMask(input.chronicConditions ?? []);
  }

  let battery = BATTERY_UNKNOWN;
  if (input.batteryPct !== undefined && input.batteryPct !== null) {
    if (!isFiniteNumber(input.batteryPct) || input.batteryPct < 0 || input.batteryPct > 100) {
      throw new ProtocolError('INVALID_BATTERY', 'batteryPct must be between 0 and 100');
    }
    battery = Math.round(input.batteryPct);
  }

  const hasGps = input.lat !== undefined && input.lat !== null;
  const hasLng = input.lng !== undefined && input.lng !== null;
  if (hasGps !== hasLng) {
    throw new ProtocolError('INVALID_COORDINATES', 'lat and lng must be supplied together');
  }
  let lat = 0;
  let lng = 0;
  if (hasGps) {
    if (!isFiniteNumber(input.lat) || input.lat < LAT_MIN || input.lat > LAT_MAX) {
      throw new ProtocolError('INVALID_COORDINATES', 'lat must be between -90 and 90');
    }
    if (!isFiniteNumber(input.lng) || input.lng < LNG_MIN || input.lng > LNG_MAX) {
      throw new ProtocolError('INVALID_COORDINATES', 'lng must be between -180 and 180');
    }
    lat = Math.round(input.lat * 1e7);
    lng = Math.round(input.lng * 1e7);
  }

  const hasAltitude = input.altitudeM !== undefined && input.altitudeM !== null;
  let altitude = 0;
  if (hasAltitude) {
    if (!isFiniteNumber(input.altitudeM) || input.altitudeM < ALT_MIN || input.altitudeM > ALT_MAX) {
      throw new ProtocolError(
        'INVALID_ALTITUDE',
        `altitudeM must be between ${ALT_MIN} and ${ALT_MAX}`,
      );
    }
    altitude = Math.round(input.altitudeM);
  }

  const flags = (hasGps ? FLAG_HAS_GPS : 0) | (hasAltitude ? FLAG_HAS_ALTITUDE : 0);
  const bytes = new Uint8Array(SIZES.payload);
  const view = new DataView(bytes.buffer);

  bytes[0] = PROTOCOL_VERSION;
  bytes.set(victimId, 1);
  bytes[7] = triage | (blood << 2) | (flags << 6);
  bytes[8] = chronicMask;
  bytes[9] = battery;
  view.setInt32(10, lat, true);
  view.setInt32(14, lng, true);
  view.setInt16(18, altitude, true);
  view.setUint32(20, createdAtSeconds(input.createdAt), true);

  return bytes;
}

/**
 * Decode exactly 24 bytes back into a validated payload object.
 * @param {Uint8Array} bytes
 * @returns {DecodedSOSPayload}
 */
export function decodeSOSPayload(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== SIZES.payload) {
    throw new ProtocolError(
      'INVALID_PAYLOAD_LENGTH',
      `Payload must be exactly ${SIZES.payload} bytes`,
      { actual: bytes instanceof Uint8Array ? bytes.length : null },
    );
  }
  if (bytes[0] !== PROTOCOL_VERSION) {
    throw new ProtocolError('UNSUPPORTED_VERSION', `Unsupported payload version: ${bytes[0]}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const packed = bytes[7];
  const triage = packed & 0x3;
  const blood = (packed >> 2) & 0xf;
  const flags = (packed >> 6) & 0x3;

  if (triage > 2) {
    throw new ProtocolError('INVALID_TRIAGE', `Invalid triage code: ${triage}`);
  }
  if (blood >= BLOOD_TYPES.length) {
    throw new ProtocolError('INVALID_BLOOD_TYPE', `Invalid blood type code: ${blood}`);
  }

  const rawBattery = bytes[9];
  if (rawBattery !== BATTERY_UNKNOWN && rawBattery > 100) {
    throw new ProtocolError('INVALID_BATTERY', `Invalid battery value: ${rawBattery}`);
  }

  const hasGps = (flags & FLAG_HAS_GPS) !== 0;
  const hasAltitude = (flags & FLAG_HAS_ALTITUDE) !== 0;
  const rawLat = view.getInt32(10, true);
  const rawLng = view.getInt32(14, true);
  const rawAltitude = view.getInt16(18, true);
  const createdAtEpoch = view.getUint32(20, true);

  if (hasGps && (Math.abs(rawLat) > LAT_MAX * 1e7 || Math.abs(rawLng) > LNG_MAX * 1e7)) {
    throw new ProtocolError('INVALID_COORDINATES', 'Decoded coordinates are out of range');
  }
  if (hasAltitude && (rawAltitude < ALT_MIN || rawAltitude > ALT_MAX)) {
    throw new ProtocolError('INVALID_ALTITUDE', 'Decoded altitude is out of range');
  }

  const victimId = bytes.slice(1, 1 + SIZES.victimId);

  return {
    version: bytes[0],
    victimId,
    victimIdHex: victimIdToHex(victimId),
    triage: TRIAGE_NAMES[triage],
    triageRank: triage,
    bloodType: BLOOD_TYPES[blood],
    bloodTypeCode: blood,
    chronicMask: bytes[8],
    chronicConditions: maskToConditions(bytes[8]),
    batteryPct: rawBattery === BATTERY_UNKNOWN ? null : rawBattery,
    lat: hasGps ? rawLat / 1e7 : null,
    lng: hasGps ? rawLng / 1e7 : null,
    altitudeM: hasAltitude ? rawAltitude : null,
    hasGps,
    hasAltitude,
    createdAtEpoch,
    createdAt: new Date(createdAtEpoch * 1000).toISOString(),
  };
}

/** Total payload size in bytes. */
export const PAYLOAD_SIZE = SIZES.payload;
