import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOOD_TYPES,
  PAYLOAD_SIZE,
  TRIAGE_NAMES,
  decodeSOSPayload,
  encodeSOSPayload,
  toHex,
} from '../src/index.js';
import { ProtocolError } from '../src/errors.js';

const BASE = {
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

test('golden vector: 24-byte payload is stable', () => {
  assert.equal(
    toHex(encodeSOSPayload(BASE)),
    '01a1b2c3d4e5f6de032a28896516c8053f16800200b95569',
  );
  assert.equal(PAYLOAD_SIZE, 24);
});

test('round-trips every triage, blood type and condition combination', () => {
  for (const triage of TRIAGE_NAMES) {
    for (const bloodType of BLOOD_TYPES) {
      for (const conditions of [[], ['diabetes'], ['heart', 'asthma'], ['other', 'dialysis']]) {
        const decoded = decodeSOSPayload(
          encodeSOSPayload({
            ...BASE,
            triage,
            bloodType,
            chronicConditions: conditions,
          }),
        );
        assert.equal(decoded.triage, triage);
        assert.equal(decoded.bloodType, bloodType);
        assert.deepEqual([...decoded.chronicConditions].sort(), [...conditions].sort());
      }
    }
  }
});

test('unknown sensors are encoded as absent, not as zero', () => {
  const decoded = decodeSOSPayload(
    encodeSOSPayload({
      victimId: '000000000001',
      triage: 'conscious',
      batteryPct: null,
      lat: null,
      lng: null,
      altitudeM: null,
      createdAt: 1767225600,
    }),
  );
  assert.equal(decoded.batteryPct, null);
  assert.equal(decoded.hasGps, false);
  assert.equal(decoded.lat, null);
  assert.equal(decoded.lng, null);
  assert.equal(decoded.hasAltitude, false);
  assert.equal(decoded.altitudeM, null);
});

test('negative altitude (basement) survives the int16 encoding', () => {
  const decoded = decodeSOSPayload(
    encodeSOSPayload({ ...BASE, altitudeM: -12 }),
  );
  assert.equal(decoded.altitudeM, -12);
  assert.equal(decoded.hasAltitude, true);
});

test('latitude/longitude keep 7 decimal places', () => {
  const decoded = decodeSOSPayload(encodeSOSPayload(BASE));
  assert.ok(Math.abs(decoded.lat - 37.5753) < 1e-7);
  assert.ok(Math.abs(decoded.lng - 37.3229) < 1e-7);
});

test('createdAt accepts Date, seconds and milliseconds', () => {
  const fromDate = decodeSOSPayload(encodeSOSPayload({ ...BASE, createdAt: new Date(1767225600000) }));
  const fromSeconds = decodeSOSPayload(encodeSOSPayload({ ...BASE, createdAt: 1767225600 }));
  const fromMs = decodeSOSPayload(encodeSOSPayload({ ...BASE, createdAt: 1767225600000 }));
  assert.equal(fromDate.createdAtEpoch, 1767225600);
  assert.equal(fromSeconds.createdAtEpoch, 1767225600);
  assert.equal(fromMs.createdAtEpoch, 1767225600);
});

test('rejects invalid input before it reaches the radio', () => {
  const cases = [
    [{ ...BASE, batteryPct: 101 }, 'INVALID_BATTERY'],
    [{ ...BASE, batteryPct: -1 }, 'INVALID_BATTERY'],
    [{ ...BASE, triage: 'dead' }, 'INVALID_TRIAGE'],
    [{ ...BASE, bloodType: 'Z+' }, 'INVALID_BLOOD_TYPE'],
    [{ ...BASE, lat: 91 }, 'INVALID_COORDINATES'],
    [{ ...BASE, lng: -181 }, 'INVALID_COORDINATES'],
    [{ ...BASE, lat: undefined }, 'INVALID_COORDINATES'],
    [{ ...BASE, altitudeM: 10_000 }, 'INVALID_ALTITUDE'],
    [{ ...BASE, chronicConditions: ['broken'] }, 'INVALID_CONDITION'],
    [{ ...BASE, victimId: 'abcd' }, 'INVALID_VICTIM_ID'],
    [{ ...BASE, createdAt: -1 }, 'INVALID_TIMESTAMP'],
  ];
  for (const [input, code] of cases) {
    assert.throws(() => encodeSOSPayload(input), (error) => {
      assert.ok(error instanceof ProtocolError, `${code}: expected ProtocolError`);
      assert.equal(error.code, code);
      return true;
    });
  }
});

test('decode rejects truncation and unsupported versions', () => {
  const valid = encodeSOSPayload(BASE);
  assert.throws(
    () => decodeSOSPayload(valid.subarray(0, 23)),
    (error) => error.code === 'INVALID_PAYLOAD_LENGTH',
  );
  const badVersion = valid.slice();
  badVersion[0] = 9;
  assert.throws(() => decodeSOSPayload(badVersion), (error) => error.code === 'UNSUPPORTED_VERSION');
});
