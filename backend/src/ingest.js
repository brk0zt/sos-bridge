/**
 * Satellite ingest pipeline.
 *
 * A relay batch carries encrypted envelopes (or raw BLE frames for gateways
 * that forward advertisements verbatim) plus relay metadata. The authority
 * decrypts each envelope, validates its authenticated header, deduplicates the
 * logical SOS and stores a dashboard-ready alert.
 *
 * A malformed or unauthentic packet never aborts the batch: it is counted,
 * recorded as a failure and surfaced on the dashboard.
 */
import {
  BleReassembler,
  ProtocolError,
  estimateFloor,
  fromBase64Url,
  proximityBand,
  rssiToMeters,
  sha256,
  toHex,
  tryOpenSOSEnvelope,
} from '@sos-bridge/protocol';
import { ApiError } from './errors.js';

const RELAY_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

/** @param {unknown} value */
function optionalDate(value, field) {
  if (value === undefined || value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, 'INVALID_TIMESTAMP', `${field} must be an ISO timestamp`);
  }
  return date.toISOString();
}

/** @param {unknown} value */
function optionalRssi(value) {
  if (value === undefined || value === null) return null;
  const rssi = Number(value);
  if (!Number.isFinite(rssi) || rssi < -150 || rssi > 0) {
    throw new ApiError(400, 'INVALID_RSSI', 'rssi must be between -150 and 0 dBm');
  }
  return rssi;
}

/**
 * @param {unknown} input
 * @returns {{ relayId: string, rssi: number|null, hopCount: number, connectivity: string,
 *   receivedAt: string|null, forwardedAt: string|null, position: {lat:number,lng:number}|null }}
 */
function normalizeRelay(input) {
  if (!input || typeof input !== 'object') {
    throw new ApiError(400, 'INVALID_RELAY', 'relay metadata is required');
  }
  const relayId = String(input.relayId ?? '').trim();
  if (!RELAY_ID_PATTERN.test(relayId)) {
    throw new ApiError(
      400,
      'INVALID_RELAY_ID',
      'relayId must be 1-64 chars of letters, digits, dot, colon, dash or underscore',
    );
  }
  const hopCount = Number(input.hopCount ?? 1);
  if (!Number.isInteger(hopCount) || hopCount < 0 || hopCount > 8) {
    throw new ApiError(400, 'INVALID_HOP_COUNT', 'hopCount must be an integer between 0 and 8');
  }
  const position =
    input.position &&
    Number.isFinite(Number(input.position.lat)) &&
    Number.isFinite(Number(input.position.lng))
      ? { lat: Number(input.position.lat), lng: Number(input.position.lng) }
      : null;

  return {
    relayId,
    rssi: optionalRssi(input.rssi),
    hopCount,
    connectivity: String(input.connectivity ?? 'satellite').slice(0, 32),
    receivedAt: optionalDate(input.receivedAt, 'relay.receivedAt'),
    forwardedAt: optionalDate(input.forwardedAt, 'relay.forwardedAt'),
    position,
  };
}

/**
 * @param {object} deps
 * @param {{ privateKey: Uint8Array }} deps.authority
 * @param {import('./store.js').AlertStore} deps.store
 * @param {ReturnType<import('./config.js').loadConfig>} deps.config
 */
export function createIngestService({ authority, store, config }) {
  /**
   * @param {unknown} body
   * @returns {Promise<object>}
   */
  async function ingestBatch(body) {
    if (!body || typeof body !== 'object') {
      throw new ApiError(400, 'INVALID_BODY', 'JSON body with relay and packets is required');
    }
    const relay = normalizeRelay(body.relay);
    if (!Array.isArray(body.packets) || body.packets.length === 0) {
      throw new ApiError(400, 'INVALID_PACKETS', 'packets must be a non-empty array');
    }
    if (body.packets.length > config.maxBatchPackets) {
      throw new ApiError(
        413,
        'BATCH_TOO_LARGE',
        `At most ${config.maxBatchPackets} packets per batch`,
      );
    }

    const nowIso = new Date().toISOString();
    store.registerRelay({
      relayId: relay.relayId,
      at: relay.receivedAt ?? nowIso,
      rssi: relay.rssi,
      packets: body.packets.length,
    });

    let decrypted = 0;
    let duplicates = 0;
    let failed = 0;
    const newAlerts = [];

    for (const packet of body.packets) {
      let envelope;
      let packetId = null;
      try {
        if (!packet || typeof packet !== 'object') {
          throw new ApiError(400, 'INVALID_PACKET', 'Each packet must be an object');
        }

        if (typeof packet.envelope === 'string') {
          envelope = fromBase64Url(packet.envelope);
        } else if (Array.isArray(packet.advFrames)) {
          envelope = reassembleFrames(packet.advFrames);
        } else {
          throw new ApiError(
            400,
            'MISSING_PACKET',
            'Packet requires envelope (base64url) or advFrames[]',
          );
        }

        packetId = packet.packetId
          ? String(packet.packetId).slice(0, 32)
          : await derivePacketId(envelope);

        if (envelope.length < 67 || envelope.length > 1024) {
          throw new ApiError(400, 'INVALID_ENVELOPE_LENGTH', 'Envelope length is implausible');
        }

        const result = await tryOpenSOSEnvelope(envelope, authority.privateKey);
        if (!result.ok) {
          throw result.error;
        }
        const payload = result.payload;

        const rssi = optionalRssi(packet.rssi) ?? relay.rssi;
        const distanceM =
          Number.isFinite(Number(packet.distanceM)) && packet.distanceM !== null
            ? Number(Number(packet.distanceM).toFixed(1))
            : rssi === null
              ? null
              : rssiToMeters(rssi);
        const band = proximityBand(distanceM);
        const receivedAt = optionalDate(packet.receivedAt, 'packet.receivedAt') ?? relay.receivedAt ?? nowIso;

        const alert = {
          id: `${payload.victimIdHex}-${payload.createdAtEpoch}`,
          sosKey: `${payload.victimIdHex}:${payload.createdAtEpoch}`,
          packetId,
          victimId: payload.victimIdHex,
          victimTag: toHex(envelope.slice(3, 7)),
          triage: payload.triage,
          triageRank: payload.triageRank,
          bloodType: payload.bloodType,
          chronicConditions: payload.chronicConditions,
          batteryPct: payload.batteryPct,
          lat: payload.lat,
          lng: payload.lng,
          hasGps: payload.hasGps,
          altitudeM: payload.altitudeM,
          floorEstimate: estimateFloor(payload.altitudeM, config.groundAltitudeM),
          createdAt: payload.createdAt,
          createdAtEpoch: payload.createdAtEpoch,
          receivedAt,
          relay: {
            relayId: relay.relayId,
            rssi,
            distanceM,
            proximity: { key: band.key, label: band.label },
            hopCount: relay.hopCount,
            connectivity: relay.connectivity,
            receivedAt,
          },
          sightings: [
            {
              relayId: relay.relayId,
              rssi,
              distanceM,
              hopCount: relay.hopCount,
              receivedAt,
            },
          ],
          envelopeBytes: envelope.length,
          payloadBytes: 24,
        };

        const { duplicate } = store.addAlert(alert);
        if (duplicate) {
          duplicates += 1;
          store.notePacket('duplicate');
        } else {
          decrypted += 1;
          newAlerts.push(alert);
          store.notePacket('decrypted');
        }
      } catch (error) {
        failed += 1;
        const code =
          error instanceof ProtocolError || error instanceof ApiError
            ? error.code
            : 'INGEST_FAILED';
        const message = error instanceof Error ? error.message : 'Unknown ingest failure';
        store.notePacket('failed');
        store.recordFailure({
          packetId: packetId ?? undefined,
          relayId: relay.relayId,
          code,
          message,
        });
      }
    }

    return {
      accepted: decrypted + duplicates,
      decrypted,
      duplicates,
      failed,
      alerts: newAlerts.map((alert) => ({
        id: alert.id,
        triage: alert.triage,
        victimId: alert.victimId,
      })),
      groundAltitudeM: config.groundAltitudeM,
    };
  }

  /**
   * Reassemble BLE frames forwarded by a gateway. Frames may arrive in any
   * order; incomplete transfers are rejected without touching other packets.
   * @param {unknown[]} frames
   */
  function reassembleFrames(frames) {
    if (frames.length === 0 || frames.length > 16) {
      throw new ApiError(400, 'INVALID_FRAMES', 'advFrames must contain 1-16 frames');
    }
    const reassembler = new BleReassembler();
    let envelope = null;
    for (const frame of frames) {
      if (typeof frame !== 'string') {
        throw new ApiError(400, 'INVALID_FRAMES', 'advFrames entries must be base64url strings');
      }
      const event = reassembler.addFrame(fromBase64Url(frame));
      if (event.status === 'complete') envelope = event.envelope;
    }
    if (!envelope) {
      throw new ApiError(422, 'INCOMPLETE_PACKET', 'Not all BLE chunks arrived');
    }
    return envelope;
  }

  /** @param {Uint8Array} envelope */
  async function derivePacketId(envelope) {
    return toHex((await sha256(envelope)).slice(0, 8));
  }

  return { ingestBatch };
}
