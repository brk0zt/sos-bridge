import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateFloor,
  formatFloor,
  haversineMeters,
  pressureToAltitudeM,
  proximityBand,
  rssiToMeters,
} from '../src/index.js';

test('pressure converts to altitude with the ISA formula', () => {
  assert.ok(Math.abs(pressureToAltitudeM(1013.25)) < 0.01);
  const at1000 = pressureToAltitudeM(1000);
  assert.ok(at1000 > 100 && at1000 < 120, `expected ~110 m, got ${at1000}`);
  assert.ok(pressureToAltitudeM(900) > at1000, 'lower pressure means higher altitude');
  assert.throws(() => pressureToAltitudeM(1200), RangeError);
});

test('RSSI decays monotonically with distance and gives a 1 m reference', () => {
  const oneMetre = rssiToMeters(-59);
  assert.ok(oneMetre > 0.9 && oneMetre <= 1.05, `expected ~1 m, got ${oneMetre}`);
  let previous = 0;
  for (const rssi of [-40, -50, -59, -70, -80, -90, -100]) {
    const metres = rssiToMeters(rssi);
    assert.ok(metres > previous, 'weaker signal must mean more distance');
    previous = metres;
  }
  assert.ok(Number.isNaN(rssiToMeters(Number.NaN)));
});

test('proximity bands are stable and used by the dashboard', () => {
  assert.equal(proximityBand(2).key, 'immediate');
  assert.equal(proximityBand(12).key, 'near');
  assert.equal(proximityBand(35).key, 'mid');
  assert.equal(proximityBand(120).key, 'far');
  assert.equal(proximityBand(null).key, 'unknown');
});

test('floor estimation uses a configurable ground altitude', () => {
  assert.equal(estimateFloor(640, 640), 0);
  assert.equal(estimateFloor(649, 640), 3);
  assert.equal(estimateFloor(631, 640), -3);
  assert.equal(estimateFloor(640, 640, 3.2), 0);
  assert.equal(estimateFloor(null, 640), null);
  assert.equal(formatFloor(0), 'Ground floor');
  assert.equal(formatFloor(-2), 'Basement 2');
  assert.equal(formatFloor(7), 'Floor 7');
});

test('haversine distance is accurate at demo scale', () => {
  const a = { lat: 37.5753, lng: 37.3229 };
  const b = { lat: 37.5753, lng: 37.3239 };
  const metres = haversineMeters(a, b);
  assert.ok(metres > 85 && metres < 95, `expected ~88 m, got ${metres}`);
  assert.equal(haversineMeters(a, a), 0);
});
