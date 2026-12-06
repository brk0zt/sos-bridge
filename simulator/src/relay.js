/**
 * Mock BLE relay. It only sees advertisement frames, an RSSI value and a
 * timestamp — exactly what a real relay would see. It reassembles chunks,
 * queues the encrypted envelopes offline and can later flush them to the
 * satellite gateway.
 */
import { BleReassembler, rssiToMeters, toBase64Url } from '@sos-bridge/protocol';

/**
 * @typedef {object} RelaySighting
 * @property {Uint8Array} envelope
 * @property {number} rssi
 * @property {number} distanceM
 * @property {number} heardAt epoch ms
 * @property {number} packetId
 * @property {number} frames
 */

export class MockRelay {
  /**
   * @param {object} options
   * @param {string} options.relayId
   * @param {{ lat: number, lng: number }} options.position
   * @param {number} [options.rangeM]
   * @param {number} [options.txPowerDbm]
   * @param {number} [options.pathLossExponent]
   * @param {number} [options.rssiNoiseDb]
   * @param {() => number} [options.random]
   * @param {() => number} [options.now]
   * @param {number} [options.ttlMs]
   */
  constructor({
    relayId,
    position,
    rangeM = 180,
    txPowerDbm = -59,
    pathLossExponent = 2.2,
    rssiNoiseDb = 3,
    random = Math.random,
    now = Date.now,
    ttlMs = 120_000,
  }) {
    this.relayId = relayId;
    this.position = position;
    this.rangeM = rangeM;
    this.txPowerDbm = txPowerDbm;
    this.pathLossExponent = pathLossExponent;
    this.rssiNoiseDb = rssiNoiseDb;
    this.random = random;
    this.now = now;
    this.reassembler = new BleReassembler({ ttlMs, now });
    /** @type {RelaySighting[]} */
    this.queue = [];
    this.framesHeard = 0;
    this.packetsCompleted = 0;
    this.packetsDropped = 0;
  }

  /**
   * Hear a victim's advertisement frames.
   * @param {{ frames: Uint8Array[], position: { lat: number, lng: number } }} victim
   * @param {number} [distanceM] Pre-computed distance (skips haversine).
   * @returns {{ heard: boolean, rssi: number, completed: number }}
   */
  hear(victim, distanceM) {
    const distance = distanceM ?? 0;
    const rssi =
      this.txPowerDbm -
      10 * this.pathLossExponent * Math.log10(Math.max(1, distance)) +
      (this.random() * 2 - 1) * this.rssiNoiseDb;

    if (distance > this.rangeM || rssi < -110) {
      return { heard: false, rssi: Math.round(rssi), completed: 0 };
    }

    let completed = 0;
    for (const frame of victim.frames) {
      this.framesHeard += 1;
      const event = this.reassembler.addFrame(frame, {
        relayId: this.relayId,
        rssi,
        heardAt: this.now(),
      });
      if (event.status === 'complete') {
        completed += 1;
        this.packetsCompleted += 1;
        this.queue.push({
          envelope: event.envelope,
          rssi: Number(rssi.toFixed(1)),
          distanceM: Number(distance.toFixed(2)),
          heardAt: this.now(),
          packetId: event.packetId,
          frames: event.frameCount,
        });
      }
    }
    return { heard: true, rssi: Number(rssi.toFixed(1)), completed };
  }

  /** @returns {RelaySighting[]} */
  drain() {
    const packets = this.queue;
    this.queue = [];
    return packets;
  }

  /** Packet metadata the gateway expects, without the ciphertext. */
  describe() {
    return {
      relayId: this.relayId,
      position: this.position,
      framesHeard: this.framesHeard,
      packetsCompleted: this.packetsCompleted,
      queued: this.queue.length,
    };
  }

  /** Convert queued sightings into ingest packets. */
  static toIngestPackets(sightings, toBase64 = (bytes) => toBase64Url(bytes)) {
    return sightings.map((sighting) => ({
      packetId: sighting.packetId.toString(16).padStart(4, '0'),
      envelope: toBase64(sighting.envelope),
      rssi: sighting.rssi,
      distanceM: sighting.distanceM,
      receivedAt: new Date(sighting.heardAt).toISOString(),
      frames: sighting.frames,
    }));
  }
}

/** Estimate meters for a sighting (exported for dashboards/tests). */
export function sightingDistance(rssi) {
  return rssiToMeters(rssi);
}
