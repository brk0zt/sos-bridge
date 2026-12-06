/**
 * BLE advertising transport.
 *
 * Legacy BLE advertisements are limited to 31 bytes. A 91-byte sealed
 * envelope therefore travels as six 21-byte frames:
 *
 *   byte 0      u8   adv format version (1)
 *   bytes 1-2   u16  transport packet id (FNV-1a of the envelope, LE)
 *   byte 3      u8   high nibble = chunk index, low nibble = chunkCount - 1
 *   byte 4      u8   valid data length in this frame (1..16)
 *   bytes 5-20  16B  envelope fragment
 *
 * The explicit length avoids zero padding in the final chunk, which would
 * otherwise corrupt the envelope. With the 4-byte manufacturer-data AD
 * structure this is 28 of the 31 legacy advertisement bytes. The same chunker
 * works for extended advertising by raising `dataPerFrame`.
 */
import { SIZES, MAX_ENVELOPE_BYTES } from './constants.js';
import { ProtocolError } from './errors.js';
import { concatBytes } from './bytes.js';

const ADV_VERSION = 1;

/** @param {Uint8Array} envelope @returns {number} uint16 transport id */
export function transportPacketId(envelope) {
  let hash = 0x811c9dc5;
  for (const byte of envelope) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash & 0xffff;
}

/**
 * Split a sealed envelope into fixed-size advertisement frames.
 * @param {Uint8Array} envelope
 * @param {{ packetId?: number, dataPerFrame?: number }} [options]
 * @returns {{ packetId: number, frameCount: number, frames: Uint8Array[] }}
 */
export function chunkEnvelope(envelope, options = {}) {
  if (!(envelope instanceof Uint8Array) || envelope.length === 0) {
    throw new ProtocolError('INVALID_ENVELOPE', 'Envelope must be a non-empty Uint8Array');
  }
  if (envelope.length > MAX_ENVELOPE_BYTES) {
    throw new ProtocolError(
      'ENVELOPE_TOO_LARGE',
      `Envelope is ${envelope.length} bytes; BLE chunker supports at most ${MAX_ENVELOPE_BYTES}`,
    );
  }

  const dataPerFrame = options.dataPerFrame ?? SIZES.advData;
  if (!Number.isInteger(dataPerFrame) || dataPerFrame < 8 || dataPerFrame > 251) {
    throw new ProtocolError('INVALID_MTU', `dataPerFrame must be between 8 and 251`);
  }
  const frameCount = Math.ceil(envelope.length / dataPerFrame);
  if (frameCount > SIZES.maxAdvChunks) {
    throw new ProtocolError('ENVELOPE_TOO_LARGE', 'Too many advertisement chunks');
  }

  const packetId = options.packetId ?? transportPacketId(envelope);
  if (!Number.isInteger(packetId) || packetId < 0 || packetId > 0xffff) {
    throw new ProtocolError('INVALID_PACKET_ID', 'packetId must be a uint16');
  }

  const frameSize = dataPerFrame + SIZES.advHeader;
  const frames = [];
  for (let index = 0; index < frameCount; index += 1) {
    const frame = new Uint8Array(frameSize);
    frame[0] = ADV_VERSION;
    frame[1] = packetId & 0xff;
    frame[2] = (packetId >> 8) & 0xff;
    frame[3] = ((index << 4) | (frameCount - 1)) & 0xff;
    const start = index * dataPerFrame;
    const slice = envelope.subarray(
      start,
      Math.min(start + dataPerFrame, envelope.length),
    );
    frame[4] = slice.length;
    frame.set(slice, SIZES.advHeader);
    frames.push(frame);
  }

  return { packetId, frameCount, frames };
}

/**
 * @param {Uint8Array} frame
 * @returns {{ version: number, packetId: number, index: number, count: number, length: number, data: Uint8Array }}
 */
export function parseAdvFrame(frame) {
  if (!(frame instanceof Uint8Array) || frame.length < SIZES.advHeader + 1) {
    throw new ProtocolError('INVALID_FRAME', 'Advertisement frame is too short');
  }
  if (frame[0] !== ADV_VERSION) {
    throw new ProtocolError('UNSUPPORTED_VERSION', `Unsupported adv version: ${frame[0]}`);
  }
  const packetId = frame[1] | (frame[2] << 8);
  const index = frame[3] >> 4;
  const count = (frame[3] & 0x0f) + 1;
  const length = frame[4];
  if (index >= count) {
    throw new ProtocolError(
      'INVALID_FRAME',
      `Chunk index ${index} is outside chunk count ${count}`,
    );
  }
  const available = frame.length - SIZES.advHeader;
  if (length < 1 || length > available) {
    throw new ProtocolError(
      'INVALID_FRAME',
      `Chunk length ${length} does not fit ${available} data bytes`,
    );
  }
  if (index < count - 1 && length !== available) {
    throw new ProtocolError('INVALID_FRAME', 'Only the final chunk may be short');
  }
  return {
    version: frame[0],
    packetId,
    index,
    count,
    length,
    data: frame.subarray(SIZES.advHeader, SIZES.advHeader + length),
  };
}

/**
 * Collects advertisement chunks until an envelope is complete.
 * Handles out-of-order delivery, duplicates, interleaved packets and stale
 * buffers (e.g. a victim that walked out of range mid-transfer).
 */
export class BleReassembler {
  /**
   * @param {{ ttlMs?: number, maxPending?: number, now?: () => number }} [options]
   */
  constructor(options = {}) {
    this.ttlMs = options.ttlMs ?? 120_000;
    this.maxPending = options.maxPending ?? 64;
    this.now = options.now ?? (() => Date.now());
    /** @type {Map<number, {
     *   count: number,
     *   chunks: Map<number, Uint8Array>,
     *   firstSeen: number,
     *   lastSeen: number,
     *   meta: Record<string, unknown>
     * }>} */
    this.pending = new Map();
  }

  purge(now = this.now()) {
    for (const [packetId, entry] of this.pending) {
      if (now - entry.lastSeen > this.ttlMs) this.pending.delete(packetId);
    }
  }

  /** @returns {number} */
  get pendingCount() {
    return this.pending.size;
  }

  /**
   * @param {Uint8Array} frame
   * @param {Record<string, unknown>} [meta] Relay metadata to attach (rssi, heardAt...).
   * @returns {{
   *   status: 'chunk' | 'complete' | 'duplicate' | 'expired',
   *   packetId: number,
   *   index?: number,
   *   count?: number,
   *   received?: number,
   *   envelope?: Uint8Array,
   *   frameCount?: number,
   *   meta?: Record<string, unknown>
   * }}
   */
  addFrame(frame, meta = {}) {
    const now = this.now();
    this.purge(now);
    const parsed = parseAdvFrame(frame);

    let entry = this.pending.get(parsed.packetId);
    if (entry && entry.count !== parsed.count) {
      throw new ProtocolError(
        'INVALID_FRAME',
        `Chunk count changed mid-transfer for packet ${parsed.packetId}`,
      );
    }

    if (!entry) {
      while (this.pending.size >= this.maxPending) {
        const oldest = [...this.pending.entries()].sort(
          (a, b) => a[1].lastSeen - b[1].lastSeen,
        )[0];
        this.pending.delete(oldest[0]);
      }
      entry = {
        count: parsed.count,
        chunks: new Map(),
        firstSeen: now,
        lastSeen: now,
        meta: { ...meta },
      };
      this.pending.set(parsed.packetId, entry);
    }

    entry.lastSeen = now;
    if (entry.chunks.has(parsed.index)) {
      return {
        status: 'duplicate',
        packetId: parsed.packetId,
        index: parsed.index,
        count: entry.count,
        received: entry.chunks.size,
      };
    }

    entry.chunks.set(parsed.index, parsed.data.slice());

    if (entry.chunks.size < entry.count) {
      return {
        status: 'chunk',
        packetId: parsed.packetId,
        index: parsed.index,
        count: entry.count,
        received: entry.chunks.size,
      };
    }

    const parts = [];
    for (let i = 0; i < entry.count; i += 1) {
      const part = entry.chunks.get(i);
      if (!part) {
        throw new ProtocolError('INVALID_FRAME', `Missing chunk ${i} after completing packet`);
      }
      parts.push(part);
    }
    this.pending.delete(parsed.packetId);

    return {
      status: 'complete',
      packetId: parsed.packetId,
      count: entry.count,
      frameCount: entry.count,
      envelope: concatBytes(parts),
      meta: entry.meta,
    };
  }
}

/**
 * Convenience helper for tests, the backend and the simulator: feed frames in
 * any order and return the reassembled envelope, or null if incomplete.
 * @param {Uint8Array[]} frames
 * @param {ConstructorParameters<typeof BleReassembler>[0]} [options]
 * @returns {Uint8Array | null}
 */
export function reassembleAdvFrames(frames, options = {}) {
  const reassembler = new BleReassembler(options);
  let result = null;
  for (const frame of frames) {
    const event = reassembler.addFrame(frame);
    if (event.status === 'complete') result = event.envelope;
  }
  return result;
}
