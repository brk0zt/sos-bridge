import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENVELOPE_SIZE,
  authorityKeyId,
  chunkEnvelope,
  fromBase64Url,
  generateAuthorityKeyPair,
  openSOSEnvelope,
  parseEnvelope,
  publicKeyToBase64Url,
  sealSOSPayload,
  tryOpenSOSEnvelope,
  toBase64Url,
} from '../src/index.js';

const PAYLOAD = {
  victimId: 'a1b2c3d4e5f6',
  triage: 'critical',
  bloodType: 'O+',
  chronicConditions: ['diabetes', 'heart'],
  batteryPct: 42,
  lat: 37.5753,
  lng: 37.3229,
  altitudeM: 640,
  createdAt: 1767225600,
};

const FIXED_EPH = new Uint8Array(32).fill(7);
const FIXED_NONCE = new Uint8Array(12).fill(9);

test('seal → open round-trip preserves every field', async () => {
  const authority = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey, {
    ephemeralPrivateKey: FIXED_EPH,
    nonce: FIXED_NONCE,
  });
  assert.equal(envelope.length, ENVELOPE_SIZE);
  assert.equal(envelope.length, 91);

  const decoded = await openSOSEnvelope(envelope, authority.privateKey);
  assert.equal(decoded.victimIdHex, PAYLOAD.victimId);
  assert.equal(decoded.triage, 'critical');
  assert.equal(decoded.triageRank, 2);
  assert.equal(decoded.bloodType, 'O+');
  assert.deepEqual(decoded.chronicConditions, ['diabetes', 'heart']);
  assert.equal(decoded.batteryPct, 42);
  assert.ok(Math.abs(decoded.lat - 37.5753) < 1e-7);
  assert.equal(decoded.altitudeM, 640);
  assert.equal(decoded.createdAtEpoch, 1767225600);
});

test('a different authority key cannot decrypt', async () => {
  const authority = generateAuthorityKeyPair();
  const attacker = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey, {
    ephemeralPrivateKey: FIXED_EPH,
    nonce: FIXED_NONCE,
  });
  await assert.rejects(
    () => openSOSEnvelope(envelope, attacker.privateKey),
    (error) => error.code === 'DECRYPT_FAILED',
  );
});

test('tampering with ciphertext is detected by the GCM tag', async () => {
  const authority = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey, {
    ephemeralPrivateKey: FIXED_EPH,
    nonce: FIXED_NONCE,
  });
  const tampered = envelope.slice();
  tampered[60] ^= 0x01;
  await assert.rejects(
    () => openSOSEnvelope(tampered, authority.privateKey),
    (error) => error.code === 'DECRYPT_FAILED',
  );
});

test('header bytes are authenticated as AAD', async () => {
  const authority = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey, {
    ephemeralPrivateKey: FIXED_EPH,
    nonce: FIXED_NONCE,
  });
  for (const offset of [2, 3, 7]) {
    const tampered = envelope.slice();
    tampered[offset] ^= 0xff;
    await assert.rejects(
      () => openSOSEnvelope(tampered, authority.privateKey),
      (error) => error.code === 'DECRYPT_FAILED',
      `offset ${offset} must be authenticated`,
    );
  }
});

test('a fresh ephemeral key is used for every packet', async () => {
  const authority = generateAuthorityKeyPair();
  const a = await sealSOSPayload(PAYLOAD, authority.publicKey);
  const b = await sealSOSPayload(PAYLOAD, authority.publicKey);
  assert.notDeepEqual(parseEnvelope(a).ephemeralPublicKey, parseEnvelope(b).ephemeralPublicKey);
  assert.notDeepEqual(parseEnvelope(a).nonce, parseEnvelope(b).nonce);
  assert.notDeepEqual(a, b);
});

test('key ids and base64url keys are stable', async () => {
  const authority = generateAuthorityKeyPair();
  const b64 = publicKeyToBase64Url(authority.publicKey);
  assert.equal(b64.length, 43);
  assert.deepEqual(fromBase64Url(b64), authority.publicKey);
  assert.equal(await authorityKeyId(authority.publicKey), await authorityKeyId(authority.publicKey));
  assert.equal(toBase64Url(fromBase64Url(b64)), b64);
});

test('rejects malformed authority public keys', async () => {
  await assert.rejects(
    () => sealSOSPayload(PAYLOAD, new Uint8Array(32)),
    (error) => error.code === 'INVALID_PUBLIC_KEY',
  );
  await assert.rejects(
    () => sealSOSPayload(PAYLOAD, new Uint8Array(31).fill(1)),
    (error) => error.code === 'INVALID_LENGTH',
  );
});

test('tryOpenSOSEnvelope returns a failure object instead of throwing', async () => {
  const authority = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey, {
    ephemeralPrivateKey: FIXED_EPH,
    nonce: FIXED_NONCE,
  });
  const tampered = envelope.slice();
  tampered[80] ^= 0xff;
  const result = await tryOpenSOSEnvelope(tampered, authority.privateKey);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'DECRYPT_FAILED');

  const valid = await tryOpenSOSEnvelope(envelope, authority.privateKey);
  assert.equal(valid.ok, true);
  assert.equal(valid.payload.victimIdHex, PAYLOAD.victimId);
});

test('envelope chunks for BLE after sealing', async () => {
  const authority = generateAuthorityKeyPair();
  const envelope = await sealSOSPayload(PAYLOAD, authority.publicKey);
  const { frames } = chunkEnvelope(envelope);
  assert.equal(frames.length, 6);
  assert.ok(frames.every((frame) => frame.length === 21));
});
