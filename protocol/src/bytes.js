/**
 * Tiny byte helpers shared by the browser app and Node services. Implemented
 * with web standards only (TextEncoder, atob/btoa, WebCrypto) so the same file
 * runs unchanged in Vite and Node >= 22.
 */
import { ProtocolError } from './errors.js';

const encoder = new TextEncoder();

/** @param {string} text */
export function utf8(text) {
  return encoder.encode(text);
}

/**
 * @param {Uint8Array} bytes
 * @returns {string} lowercase hex
 */
export function toHex(bytes) {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

/**
 * @param {string} hex
 * @returns {Uint8Array}
 */
export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new ProtocolError('INVALID_HEX', 'Expected an even-length hex string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string} URL-safe base64 without padding
 */
export function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/u, '');
}

/**
 * @param {string} value URL-safe base64 (padding optional)
 * @returns {Uint8Array}
 */
export function fromBase64Url(value) {
  if (typeof value !== 'string') {
    throw new ProtocolError('INVALID_BASE64', 'Expected a base64url string');
  }
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new ProtocolError('INVALID_BASE64', 'Malformed base64url input');
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * @param {Uint8Array[]} parts
 * @returns {Uint8Array}
 */
export function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** @param {Uint8Array} a @param {Uint8Array} b */
export function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * SHA-256 using WebCrypto (works in Node 22+ and every modern browser).
 * @param {Uint8Array} bytes
 * @returns {Promise<Uint8Array>}
 */
export async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) {
    throw new ProtocolError(
      'CRYPTO_UNAVAILABLE',
      'WebCrypto is unavailable. Serve the app over https or localhost.',
    );
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return new Uint8Array(digest);
}

/** Cryptographically secure random bytes. @param {number} length */
export function randomBytes(length) {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

/**
 * Assert a value is a Uint8Array of an exact length.
 * @param {unknown} value
 * @param {number} length
 * @param {string} name
 * @returns {Uint8Array}
 */
export function expectBytes(value, length, name) {
  if (!(value instanceof Uint8Array) || value.length !== length) {
    throw new ProtocolError(
      'INVALID_LENGTH',
      `${name} must be a Uint8Array of ${length} bytes`,
      { name, expected: length, actual: value instanceof Uint8Array ? value.length : null },
    );
  }
  return value;
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
