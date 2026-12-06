import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENVELOPE_SIZE,
  buildEnvelope,
  buildEnvelopeHeader,
  parseEnvelope,
  SIZES,
} from '../src/index.js';

const victimTag = new Uint8Array([1, 2, 3, 4]);
const ephemeralPublicKey = new Uint8Array(32).fill(5);
const nonce = new Uint8Array(12).fill(6);
const ciphertextWithTag = new Uint8Array(40).fill(7);

function sample() {
  return buildEnvelope(
    buildEnvelopeHeader({ victimTag, ephemeralPublicKey }),
    nonce,
    ciphertextWithTag,
  );
}

test('envelope framing is 91 bytes with the documented offsets', () => {
  const envelope = sample();
  assert.equal(envelope.length, ENVELOPE_SIZE);
  assert.equal(envelope.length, 39 + 12 + 24 + 16);
  assert.equal(envelope[0], 1);
  assert.equal(envelope[1], 1);
  assert.equal(envelope[2], 0);
  assert.deepEqual(envelope.slice(3, 7), victimTag);
  assert.deepEqual(envelope.slice(7, 39), ephemeralPublicKey);
  assert.deepEqual(envelope.slice(39, 51), nonce);
  assert.equal(SIZES.envelopeHeader, 39);
});

test('parseEnvelope exposes header, nonce, ciphertext and tag', () => {
  const parsed = parseEnvelope(sample());
  assert.deepEqual(parsed.victimTag, victimTag);
  assert.deepEqual(parsed.ephemeralPublicKey, ephemeralPublicKey);
  assert.deepEqual(parsed.nonce, nonce);
  assert.equal(parsed.ciphertext.length, 24);
  assert.equal(parsed.tag.length, 16);
  assert.deepEqual(parsed.header, sample().slice(0, 39));
});

test('parseEnvelope rejects truncation, bad versions and wrong message types', () => {
  const envelope = sample();
  assert.throws(() => parseEnvelope(envelope.subarray(0, 66)), (e) => e.code === 'TRUNCATED_ENVELOPE');

  const badVersion = envelope.slice();
  badVersion[0] = 2;
  assert.throws(() => parseEnvelope(badVersion), (e) => e.code === 'UNSUPPORTED_VERSION');

  const badType = envelope.slice();
  badType[1] = 7;
  assert.throws(() => parseEnvelope(badType), (e) => e.code === 'UNSUPPORTED_MESSAGE');
});

test('buildEnvelope validates its inputs', () => {
  assert.throws(
    () => buildEnvelope(new Uint8Array(38), nonce, ciphertextWithTag),
    (e) => e.code === 'INVALID_LENGTH',
  );
  assert.throws(
    () => buildEnvelope(buildEnvelopeHeader({ victimTag, ephemeralPublicKey }), new Uint8Array(11), ciphertextWithTag),
    (e) => e.code === 'INVALID_LENGTH',
  );
  assert.throws(
    () => buildEnvelope(buildEnvelopeHeader({ victimTag, ephemeralPublicKey }), nonce, new Uint8Array(16)),
    (e) => e.code === 'INVALID_CIPHERTEXT',
  );
});
