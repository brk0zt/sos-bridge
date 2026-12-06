/**
 * Shared enums, sizes and lookup tables for the SOS-Bridge wire protocol.
 *
 * Everything here is frozen so that accidental mutation in one module can
 * never change the on-the-wire meaning of a byte.
 */

/** Format version of the plaintext SOS payload. */
export const PROTOCOL_VERSION = 1;

/** Format version of the encrypted envelope. */
export const ENVELOPE_VERSION = 1;

/** Envelope message type: a victim SOS. */
export const MESSAGE_TYPE_SOS = 1;

/** Sizes in bytes. Keep these in sync with docs/PROTOCOL.md. */
export const SIZES = Object.freeze({
  payload: 24,
  victimId: 6,
  victimTag: 4,
  publicKey: 32,
  nonce: 12,
  gcmTag: 16,
  envelopeHeader: 39,
  envelope: 91,
  advFrame: 21,
  advHeader: 5,
  advData: 16,
  maxAdvChunks: 16,
});

/**
 * Triage status. The numeric value doubles as the priority rank used by the
 * authority dashboard (2 = most urgent).
 */
export const TRIAGE = Object.freeze({
  CONSCIOUS: 0,
  INJURED: 1,
  CRITICAL: 2,
});

export const TRIAGE_NAMES = Object.freeze(['conscious', 'injured', 'critical']);

export const TRIAGE_META = Object.freeze({
  conscious: { code: TRIAGE.CONSCIOUS, rank: 0, label: 'Conscious', labelTr: 'Bilinçli' },
  injured: { code: TRIAGE.INJURED, rank: 1, label: 'Injured', labelTr: 'Yaralı' },
  critical: { code: TRIAGE.CRITICAL, rank: 2, label: 'Critical', labelTr: 'Kritik' },
});

/** Blood type enum. 0 is "unknown" so the field is always present. */
export const BLOOD_TYPES = Object.freeze([
  'unknown',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
]);

export const BLOOD_TYPE_CODES = Object.freeze(
  Object.fromEntries(BLOOD_TYPES.map((name, code) => [name, code])),
);

/**
 * Chronic condition bitmask. Bit positions are part of the wire contract.
 */
export const CHRONIC_CONDITIONS = Object.freeze([
  { bit: 0, key: 'diabetes', label: 'Diabetes', labelTr: 'Diyabet' },
  { bit: 1, key: 'heart', label: 'Heart disease', labelTr: 'Kalp' },
  { bit: 2, key: 'asthma', label: 'Asthma / COPD', labelTr: 'Astım' },
  { bit: 3, key: 'hypertension', label: 'Hypertension', labelTr: 'Tansiyon' },
  { bit: 4, key: 'pregnancy', label: 'Pregnancy', labelTr: 'Gebelik' },
  { bit: 5, key: 'mobility', label: 'Mobility impairment', labelTr: 'Hareket kısıtı' },
  { bit: 6, key: 'dialysis', label: 'Dialysis / kidney', labelTr: 'Diyaliz' },
  { bit: 7, key: 'other', label: 'Other chronic condition', labelTr: 'Diğer' },
]);

export const CHRONIC_BY_KEY = Object.freeze(
  Object.fromEntries(CHRONIC_CONDITIONS.map((c) => [c.key, c])),
);

export const CHRONIC_BY_BIT = Object.freeze(
  Object.fromEntries(CHRONIC_CONDITIONS.map((c) => [c.bit, c])),
);

/** Payload flag bits (byte 7, bits 6-7). */
export const FLAG_HAS_GPS = 0x1;
export const FLAG_HAS_ALTITUDE = 0x2;

/** Battery sentinel for "sensor unavailable". */
export const BATTERY_UNKNOWN = 0xff;

/** Barometric / floor estimation defaults. */
export const DEFAULTS = Object.freeze({
  floorHeightM: 3.0,
  groundAltitudeM: 0,
  seaLevelPressureHpa: 1013.25,
  bleTxPowerDbm: -59,
  blePathLossExponent: 2.2,
});

/** Maximum encrypted envelope the BLE chunker can carry in 16 chunks. */
export const MAX_ENVELOPE_BYTES = SIZES.advData * SIZES.maxAdvChunks;
