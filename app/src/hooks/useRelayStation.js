import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BleReassembler,
  fromBase64Url,
  rssiToMeters,
  toBase64Url,
  toHex,
} from '@sos-bridge/protocol';
import { mockBle } from '../ble/mockBus.js';
import { forwardToSatellite } from '../lib/api.js';
import { readJson, readString, writeJson, writeString } from '../lib/storage.js';

const QUEUE_KEY = 'sos.relay.queue';
const RELAY_KEY = 'sos.relay.id';
const MAX_QUEUE = 200;

function getRelayId() {
  const existing = readString(RELAY_KEY);
  if (existing) return existing;
  const id = `relay-${Math.random().toString(16).slice(2, 6)}`;
  writeString(RELAY_KEY, id);
  return id;
}

function safeEnvelope(value) {
  try {
    return value ? fromBase64Url(value) : null;
  } catch {
    return null;
  }
}

/**
 * Relay station: scans the mock BLE bus, reassembles advertisement chunks,
 * stores the encrypted queue locally and forwards it to the satellite gateway
 * when the link is "online".
 */
export function useRelayStation({ online }) {
  const [relayId] = useState(getRelayId);
  const [packets, setPackets] = useState([]);
  const [queue, setQueue] = useState(() => {
    const stored = readJson(QUEUE_KEY, []);
    return Array.isArray(stored) ? stored : [];
  });
  const [batches, setBatches] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const reassembler = useRef(new BleReassembler({ ttlMs: 120_000 }));
  const seen = useRef(new Set());
  const queueRef = useRef(queue);
  const onlineRef = useRef(online);
  const sendingRef = useRef(false);
  const retryAt = useRef(0);
  const flushRef = useRef(null);

  queueRef.current = queue;
  onlineRef.current = online;

  const persistQueue = useCallback((next) => writeJson(QUEUE_KEY, next), []);

  const upsertPacket = useCallback((packetId, patch) => {
    setPackets((previous) => {
      const index = previous.findIndex((item) => item.packetId === packetId);
      if (index === -1) return [{ packetId, ...patch }, ...previous].slice(0, 14);
      const next = previous.slice();
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }, []);

  const enqueue = useCallback(
    (item) => {
      setQueue((previous) => {
        if (previous.some((entry) => entry.packetId === item.packetId)) return previous;
        const next = [item, ...previous].slice(0, MAX_QUEUE);
        persistQueue(next);
        return next;
      });
    },
    [persistQueue],
  );

  const flush = useCallback(async () => {
    if (!onlineRef.current || sendingRef.current) return;
    const pending = queueRef.current.filter((entry) => entry.status === 'queued');
    if (pending.length === 0) return;

    sendingRef.current = true;
    setSending(true);
    setError(null);

    try {
      const batch = pending.slice(0, 50);
      const relay = {
        relayId,
        rssi: Math.max(...batch.map((entry) => entry.rssi ?? -90)),
        hopCount: 1,
        connectivity: 'satellite',
        receivedAt: batch.reduce(
          (min, entry) => (entry.receivedAt < min ? entry.receivedAt : min),
          batch[0].receivedAt,
        ),
        forwardedAt: new Date().toISOString(),
      };

      const response = await forwardToSatellite(
        relay,
        batch.map((entry) => ({
          packetId: entry.packetId,
          envelope: entry.envelope,
          rssi: entry.rssi,
          receivedAt: entry.receivedAt,
          frameCount: entry.frames,
        })),
      );

      const sentIds = new Set(batch.map((entry) => entry.packetId));
      setQueue((previous) => {
        const next = previous.filter((entry) => !sentIds.has(entry.packetId));
        persistQueue(next);
        return next;
      });
      setPackets((previous) =>
        previous.map((packet) =>
          sentIds.has(packet.packetId) ? { ...packet, status: 'forwarded' } : packet,
        ),
      );
      setBatches((previous) =>
        [
          {
            id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
            at: new Date().toISOString(),
            count: batch.length,
            decrypted: response.decrypted,
            duplicates: response.duplicates,
            failed: response.failed,
          },
          ...previous,
        ].slice(0, 6),
      );
      retryAt.current = 0;
    } catch (failure) {
      retryAt.current = Date.now() + 8000;
      setError({ key: 'relay.errSatellite', vars: { message: failure.message } });
      setQueue((previous) => {
        const next = previous.map((entry) =>
          pending.some((item) => item.packetId === entry.packetId)
            ? { ...entry, attempts: (entry.attempts ?? 0) + 1 }
            : entry,
        );
        persistQueue(next);
        return next;
      });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [persistQueue, relayId]);

  flushRef.current = flush;

  useEffect(() => {
    const unsubscribe = mockBle.subscribe((record) => {
      if (!record?.frames?.length || !record.packetId) return;
      if (seen.current.has(record.packetId)) return;
      seen.current.add(record.packetId);

      const rssi = Number.isFinite(record.rssiHint) ? record.rssiHint : -72;
      const heardAt = new Date().toISOString();
      const envelope = safeEnvelope(record.envelope);
      const tag = envelope && envelope.length >= 7 ? toHex(envelope.slice(3, 7)) : '—';
      const hint =
        record.locationHint &&
        Number.isFinite(record.locationHint.lat) &&
        Number.isFinite(record.locationHint.lng)
          ? { lat: record.locationHint.lat, lng: record.locationHint.lng }
          : null;

      upsertPacket(record.packetId, {
        status: 'receiving',
        progress: 0,
        count: record.frames.length,
        rssi,
        distanceM: rssiToMeters(rssi),
        tag,
        heardAt,
        envelopeBytes: envelope?.length ?? null,
        ...(hint ?? {}),
      });

      let completed = null;
      for (const frame of record.frames) {
        try {
          const event = reassembler.current.addFrame(fromBase64Url(frame), { rssi, heardAt });
          upsertPacket(record.packetId, {
            progress: event.received ?? 0,
            count: event.count ?? record.frames.length,
          });
          if (event.status === 'complete') completed = event;
        } catch (frameError) {
          setError({ key: 'relay.errFrame', vars: { message: frameError.message } });
        }
      }

      if (completed) {
        enqueue({
          packetId: record.packetId,
          envelope: toBase64Url(completed.envelope),
          envelopeBytes: completed.envelope.length,
          rssi,
          distanceM: rssiToMeters(rssi),
          receivedAt: heardAt,
          frames: completed.frameCount,
          queuedAt: new Date().toISOString(),
          status: 'queued',
          attempts: 0,
          ...(hint ?? {}),
        });
        upsertPacket(record.packetId, {
          status: 'queued',
          progress: completed.frameCount,
          count: completed.frameCount,
          envelopeBytes: completed.envelope.length,
        });
      }
    });

    return unsubscribe;
  }, [enqueue, upsertPacket]);

  // Forward automatically as soon as the link is online. A failed attempt
  // backs off for 8 seconds instead of hammering the gateway.
  useEffect(() => {
    if (!online) return undefined;
    if (!queue.some((entry) => entry.status === 'queued')) return undefined;
    const delay = Math.max(450, retryAt.current - Date.now());
    const timer = setTimeout(() => flushRef.current?.(), delay);
    return () => clearTimeout(timer);
  }, [online, queue]);

  const clearQueue = useCallback(() => {
    setQueue([]);
    persistQueue([]);
    setError(null);
  }, [persistQueue]);

  return {
    relayId,
    packets,
    queue,
    batches,
    sending,
    error,
    flush,
    clearQueue,
    queueBytes: queue.reduce(
      (sum, entry) => sum + (entry.envelopeBytes ?? Math.ceil((entry.envelope?.length ?? 0) * 0.75)),
      0,
    ),
  };
}
