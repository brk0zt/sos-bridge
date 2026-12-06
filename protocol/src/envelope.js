/**
 * Encrypted envelope framing.
 *
 *   0      u8   envelope version (1)
 *   1      u8   message type (1 = SOS)
 *   2      u8   flags (reserved, 0)
 *   3..6   4B   victim tag (clear, for dedupe only)
 *   7..38  32B  ephemeral X25519 public key (raw)
 *   39..50 12B  AES-GCM nonce
 *   51..   nB   ciphertext || 16B GCM tag
 *
 * Bytes 0..38 double as the AES-GCM additional authenticated data (AAD), so
 * the header cannot be altered without breaking decryption.
 */
import {
  ENVELOPE_VERSION,
  MESSAGE_TYPE_SOS,
  SIZES,
} from './constants.js';
import { ProtocolError } from './errors.js';
import { concatBytes, expectBytes } from './bytes.js';

/**
 * @param {object} params
 * @param {Uint8Array} params.victimTag
 * @param {Uint8Array} params.ephemeralPublicKey
 * @param {Uint8Array} [params.nonce]
 * @param {number} [params.flags]
 * @param {number} [params.version]
 * @param {number} [params.type]
 * @returns {Uint8Array}
 */
export function buildEnvelopeHeader({
  victimTag,
  ephemeralPublicKey,
  flags = 0,
  version = ENVELOPE_VERSION,
  type = MESSAGE_TYPE_SOS,
}) {
  expectBytes(victimTag, SIZES.victimTag, 'victimTag');
  expectBytes(ephemeralPublicKey, SIZES.publicKey, 'ephemeralPublicKey');

  const header = new Uint8Array(SIZES.envelopeHeader);
  header[0] = version;
  header[1] = type;
  header[2] = flags;
  header.set(victimTag, 3);
  header.set(ephemeralPublicKey, 7);
  return header;
}

/**
 * @param {Uint8Array} header
 * @param {Uint8Array} nonce
 * @param {Uint8Array} ciphertextWithTag
 * @returns {Uint8Array}
 */
export function buildEnvelope(header, nonce, ciphertextWithTag) {
  expectBytes(header, SIZES.envelopeHeader, 'header');
  expectBytes(nonce, SIZES.nonce, 'nonce');
  if (!(ciphertextWithTag instanceof Uint8Array) || ciphertextWithTag.length <= SIZES.gcmTag) {
    throw new ProtocolError('INVALID_CIPHERTEXT', 'Ciphertext must include a GCM tag');
  }
  return concatBytes([header, nonce, ciphertextWithTag]);
}

/**
 * @param {Uint8Array} envelope
 * @returns {{
 *   version: number,
 *   type: number,
 *   flags: number,
 *   victimTag: Uint8Array,
 *   ephemeralPublicKey: Uint8Array,
 *   nonce: Uint8Array,
 *   header: Uint8Array,
 *   ciphertextWithTag: Uint8Array,
 *   ciphertext: Uint8Array,
 *   tag: Uint8Array
 * }}
 */
export function parseEnvelope(envelope) {
  if (!(envelope instanceof Uint8Array)) {
    throw new ProtocolError('INVALID_ENVELOPE', 'Envelope must be a Uint8Array');
  }
  const min = SIZES.envelopeHeader + SIZES.nonce + SIZES.gcmTag + 1;
  if (envelope.length < min) {
    throw new ProtocolError(
      'TRUNCATED_ENVELOPE',
      `Envelope must be at least ${min} bytes (got ${envelope.length})`,
    );
  }
  if (envelope[0] !== ENVELOPE_VERSION) {
    throw new ProtocolError(
      'UNSUPPORTED_VERSION',
      `Unsupported envelope version: ${envelope[0]}`,
    );
  }
  if (envelope[1] !== MESSAGE_TYPE_SOS) {
    throw new ProtocolError('UNSUPPORTED_MESSAGE', `Unsupported message type: ${envelope[1]}`);
  }

  const header = envelope.slice(0, SIZES.envelopeHeader);
  const ephemeralPublicKey = envelope.slice(7, 7 + SIZES.publicKey);
  const nonce = envelope.slice(
    SIZES.envelopeHeader,
    SIZES.envelopeHeader + SIZES.nonce,
  );
  const ciphertextWithTag = envelope.slice(SIZES.envelopeHeader + SIZES.nonce);

  return {
    version: envelope[0],
    type: envelope[1],
    flags: envelope[2],
    victimTag: envelope.slice(3, 3 + SIZES.victimTag),
    ephemeralPublicKey,
    nonce,
    header,
    ciphertextWithTag,
    ciphertext: ciphertextWithTag.slice(0, -SIZES.gcmTag),
    tag: ciphertextWithTag.slice(-SIZES.gcmTag),
  };
}

/** Total envelope size for a 24-byte payload. */
export const ENVELOPE_SIZE = SIZES.envelope;

/** Exported for tests and diagnostics. */
export const envelopeSizeFormula = {
  header: SIZES.envelopeHeader,
  nonce: SIZES.nonce,
  tag: SIZES.gcmTag,
  payload: SIZES.payload,
  total: SIZES.envelope,
};
