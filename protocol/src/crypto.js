/**
 * Hybrid end-to-end encryption for SOS packets (ECIES pattern).
 *
 *   sender                                authority
 *   ------                                ---------
 *   1. ephemeral X25519 keypair           static X25519 keypair
 *   2. shared = X25519(ephPriv, authPub)  shared = X25519(authPriv, ephPub)
 *   3. key    = HKDF-SHA256(shared, salt=SHA256(ephPub||authPub))
 *   4. AES-256-GCM(payload, key, nonce, AAD=header)
 *
 * A fresh ephemeral key is generated for every packet, so the same plaintext
 * produces a different envelope each time and one captured packet never
 * unlocks another. Relays only ever see ciphertext, a truncated victim tag and
 * BLE metadata.
 */
import { x25519 } from '@noble/curves/ed25519.js';
import { SIZES, ENVELOPE_VERSION, MESSAGE_TYPE_SOS } from './constants.js';
import { ProtocolError } from './errors.js';
import {
  concatBytes,
  expectBytes,
  fromBase64Url,
  randomBytes,
  sha256,
  toBase64Url,
  toHex,
} from './bytes.js';
import { encodeSOSPayload, decodeSOSPayload } from './payload.js';
import { buildEnvelope, buildEnvelopeHeader, parseEnvelope } from './envelope.js';
import { victimTagOf } from './ids.js';

const HKDF_INFO = new TextEncoder().encode('sos-bridge/v1/aes-256-gcm');

/**
 * @typedef {object} AuthorityKeyPair
 * @property {Uint8Array} privateKey 32-byte X25519 scalar.
 * @property {Uint8Array} publicKey 32-byte raw X25519 public key.
 */

/**
 * Generate a fresh authority identity. In production this would live in an
 * HSM/KMS; in the MVP it is written to a local key file with mode 0600.
 * @returns {AuthorityKeyPair}
 */
export function generateAuthorityKeyPair() {
  const privateKey = x25519.utils.randomSecretKey();
  const publicKey = x25519.getPublicKey(privateKey);
  return { privateKey, publicKey };
}

/**
 * @param {unknown} publicKey
 * @returns {Uint8Array}
 */
function assertPublicKey(publicKey) {
  expectBytes(publicKey, SIZES.publicKey, 'authorityPublicKey');
  if (publicKey.every((byte) => byte === 0)) {
    throw new ProtocolError('INVALID_PUBLIC_KEY', 'Public key must not be all zeroes');
  }
  return publicKey;
}

/**
 * Derive the raw public key from a private scalar. Used to validate a stored
 * authority key file.
 * @param {Uint8Array} privateKey
 * @returns {Uint8Array}
 */
export function derivePublicKey(privateKey) {
  expectBytes(privateKey, SIZES.publicKey, 'authorityPrivateKey');
  return x25519.getPublicKey(privateKey);
}

/**
 * Short stable identifier for an authority public key (first 4 bytes of
 * SHA-256, hex). Used by clients to detect a key rotation.
 * @param {Uint8Array} publicKey
 * @returns {Promise<string>}
 */
export async function authorityKeyId(publicKey) {
  const digest = await sha256(assertPublicKey(publicKey));
  return toHex(digest.slice(0, 4));
}

/** @param {Uint8Array} publicKey */
export function publicKeyToBase64Url(publicKey) {
  return toBase64Url(assertPublicKey(publicKey));
}

/** @param {string} value */
export function publicKeyFromBase64Url(value) {
  return assertPublicKey(fromBase64Url(value));
}

/**
 * @param {Uint8Array} sharedSecret
 * @param {Uint8Array} ephemeralPublicKey
 * @param {Uint8Array} authorityPublicKey
 * @returns {Promise<CryptoKey>}
 */
async function deriveEncryptionKey(sharedSecret, ephemeralPublicKey, authorityPublicKey) {
  if (sharedSecret.every((byte) => byte === 0)) {
    throw new ProtocolError('INVALID_SHARED_SECRET', 'X25519 produced an all-zero shared secret');
  }
  const salt = await sha256(concatBytes([ephemeralPublicKey, authorityPublicKey]));
  const hkdfKey = await crypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info: HKDF_INFO },
    hkdfKey,
    256,
  );
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/**
 * Encrypt an SOS payload for the authority.
 *
 * @param {import('./payload.js').SOSPayloadInput} payload
 * @param {Uint8Array} authorityPublicKey Raw 32-byte X25519 public key.
 * @param {{ ephemeralPrivateKey?: Uint8Array, nonce?: Uint8Array }} [options]
 *   Deterministic inputs for tests and vectors; never use them in the app.
 * @returns {Promise<Uint8Array>} The sealed envelope.
 */
export async function sealSOSPayload(payload, authorityPublicKey, options = {}) {
  assertPublicKey(authorityPublicKey);
  const plaintext = encodeSOSPayload(payload);

  const ephemeralPrivateKey =
    options.ephemeralPrivateKey ?? x25519.utils.randomSecretKey();
  expectBytes(ephemeralPrivateKey, SIZES.publicKey, 'ephemeralPrivateKey');
  const ephemeralPublicKey = x25519.getPublicKey(ephemeralPrivateKey);
  const nonce = options.nonce ?? randomBytes(SIZES.nonce);
  expectBytes(nonce, SIZES.nonce, 'nonce');

  const sharedSecret = x25519.getSharedSecret(ephemeralPrivateKey, authorityPublicKey);
  const key = await deriveEncryptionKey(sharedSecret, ephemeralPublicKey, authorityPublicKey);

  const header = buildEnvelopeHeader({
    victimTag: victimTagOf(payload.victimId),
    ephemeralPublicKey,
    version: ENVELOPE_VERSION,
    type: MESSAGE_TYPE_SOS,
  });

  const ciphertextWithTag = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: header, tagLength: 128 },
      key,
      plaintext,
    ),
  );

  return buildEnvelope(header, nonce, ciphertextWithTag);
}

/**
 * Decrypt an envelope with the authority private key.
 *
 * @param {Uint8Array} envelope
 * @param {Uint8Array} authorityPrivateKey Raw 32-byte X25519 scalar.
 * @returns {Promise<import('./payload.js').DecodedSOSPayload>}
 */
export async function openSOSEnvelope(envelope, authorityPrivateKey) {
  expectBytes(authorityPrivateKey, SIZES.publicKey, 'authorityPrivateKey');
  const parsed = parseEnvelope(envelope);

  let sharedSecret;
  try {
    sharedSecret = x25519.getSharedSecret(authorityPrivateKey, parsed.ephemeralPublicKey);
  } catch (error) {
    throw new ProtocolError('DECRYPT_FAILED', 'Invalid ephemeral public key', {
      cause: error instanceof Error ? error.message : String(error),
    });
  }

  const key = await deriveEncryptionKey(
    sharedSecret,
    parsed.ephemeralPublicKey,
    x25519.getPublicKey(authorityPrivateKey),
  );

  let plaintext;
  try {
    const buffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: parsed.nonce,
        additionalData: parsed.header,
        tagLength: 128,
      },
      key,
      parsed.ciphertextWithTag,
    );
    plaintext = new Uint8Array(buffer);
  } catch {
    throw new ProtocolError(
      'DECRYPT_FAILED',
      'Envelope authentication failed (wrong key, tampered header or corrupted ciphertext)',
    );
  }

  return decodeSOSPayload(plaintext);
}

/**
 * Non-throwing convenience wrapper used by the ingest pipeline.
 * @param {Uint8Array} envelope
 * @param {Uint8Array} authorityPrivateKey
 * @returns {Promise<{ ok: true, payload: import('./payload.js').DecodedSOSPayload }
 *   | { ok: false, error: ProtocolError }>}
 */
export async function tryOpenSOSEnvelope(envelope, authorityPrivateKey) {
  try {
    return { ok: true, payload: await openSOSEnvelope(envelope, authorityPrivateKey) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof ProtocolError
          ? error
          : new ProtocolError('DECRYPT_FAILED', 'Unexpected decryption failure'),
    };
  }
}

