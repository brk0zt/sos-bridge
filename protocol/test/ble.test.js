import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BleReassembler,
  MAX_ENVELOPE_BYTES,
  SIZES,
  chunkEnvelope,
  parseAdvFrame,
  reassembleAdvFrames,
  transportPacketId,
} from '../src/index.js';

function vector(length, seed = 1) {
  return Uint8Array.from({ length }, (_, i) => (i * seed) % 256);
}

test('a 91-byte envelope becomes six 21-byte frames that fit legacy BLE', () => {
  const envelope = vector(91);
  const { frames, packetId, frameCount } = chunkEnvelope(envelope);
  assert.equal(frameCount, 6);
  assert.equal(frames.length, 6);
  assert.ok(frames.every((frame) => frame.length === SIZES.advFrame));
  // 21-byte payload + 4-byte manufacturer AD header + 3-byte flags AD = 28 of 31 bytes.
  assert.ok(frames[0].length + 4 + 3 <= 31);
  assert.equal(packetId, transportPacketId(envelope));
});

test('frames reassemble in any order', () => {
  const envelope = vector(91, 3);
  const { frames } = chunkEnvelope(envelope);
  const shuffled = [frames[3], frames[0], frames[5], frames[2], frames[4], frames[1]];
  assert.deepEqual(reassembleAdvFrames(shuffled), envelope);
});

test('duplicate chunks are ignored, not double-counted', () => {
  const envelope = vector(91);
  const { frames } = chunkEnvelope(envelope);
  const reassembler = new BleReassembler();
  assert.equal(reassembler.addFrame(frames[0], { rssi: -70 }).status, 'chunk');
  assert.equal(reassembler.addFrame(frames[0]).status, 'duplicate');
  assert.equal(reassembler.pendingCount, 1);
  for (const frame of frames.slice(1)) reassembler.addFrame(frame);
  assert.equal(reassembler.pendingCount, 0);
});

test('a missing chunk keeps the packet incomplete and then expires', () => {
  let clock = 1000;
  const reassembler = new BleReassembler({ ttlMs: 500, now: () => clock });
  const { frames } = chunkEnvelope(vector(91), { packetId: 42 });
  for (const frame of frames.slice(0, -1)) reassembler.addFrame(frame);
  assert.equal(reassembler.pendingCount, 1);
  clock += 501;
  assert.equal(reassembler.addFrame(frames[0]).status, 'chunk');
  assert.equal(reassembler.pendingCount, 1, 'expired buffer is recreated on a late chunk');
});

test('two interleaved packets do not mix their chunks', () => {
  const a = vector(91, 5);
  const b = vector(55, 9);
  const chunkedA = chunkEnvelope(a);
  const chunkedB = chunkEnvelope(b);
  const reassembler = new BleReassembler();
  const completed = new Map();
  const max = Math.max(chunkedA.frames.length, chunkedB.frames.length);
  for (let i = 0; i < max; i += 1) {
    for (const set of [chunkedA, chunkedB]) {
      const frame = set.frames[i];
      if (!frame) continue;
      const event = reassembler.addFrame(frame, { relayId: 'relay-1' });
      if (event.status === 'complete') completed.set(event.packetId, event.envelope);
    }
  }
  assert.equal(completed.size, 2);
  assert.deepEqual(completed.get(chunkedA.packetId), a);
  assert.deepEqual(completed.get(chunkedB.packetId), b);
});

test('oversized envelopes and malformed frames are rejected', () => {
  assert.throws(
    () => chunkEnvelope(new Uint8Array(MAX_ENVELOPE_BYTES + 1)),
    (e) => e.code === 'ENVELOPE_TOO_LARGE',
  );

  const badVersion = new Uint8Array(21);
  badVersion[0] = 2;
  assert.throws(() => parseAdvFrame(badVersion), (e) => e.code === 'UNSUPPORTED_VERSION');

  const badIndex = new Uint8Array(21);
  badIndex[0] = 1;
  badIndex[3] = 0x72; // index 7, count 3
  badIndex[4] = 16;
  assert.throws(() => parseAdvFrame(badIndex), (e) => e.code === 'INVALID_FRAME');

  const badLength = new Uint8Array(21);
  badLength[0] = 1;
  badLength[4] = 17; // only 16 data bytes available
  assert.throws(() => parseAdvFrame(badLength), (e) => e.code === 'INVALID_FRAME');

  assert.throws(() => parseAdvFrame(new Uint8Array(4)), (e) => e.code === 'INVALID_FRAME');
});

test('pending buffers are capped to avoid memory abuse', () => {
  const reassembler = new BleReassembler({ maxPending: 2 });
  for (let id = 0; id < 5; id += 1) {
    const { frames } = chunkEnvelope(vector(91), { packetId: id });
    reassembler.addFrame(frames[0]);
  }
  assert.equal(reassembler.pendingCount, 2);
});
