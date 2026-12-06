/**
 * Mock BLE radio for the browser demo.
 *
 * This module is the only place that fakes the radio. It mirrors what a real
 * implementation would expose: advertisement frames (base64), a transport
 * packet id and an RSSI hint. Cross-tab delivery uses BroadcastChannel, with a
 * localStorage history so a relay opened after the SOS still receives it.
 *
 * Replace this file with a native BLE peripheral bridge (Android
 * AdvertiseCallback / a custom Expo dev build) and the rest of the app is
 * unchanged.
 */
import { readJson, writeJson } from '../lib/storage.js';

const CHANNEL_NAME = 'sos-bridge/ble/v1';
const HISTORY_KEY = 'sos.ble.history';
const HISTORY_TTL_MS = 5 * 60 * 1000;
const MAX_HISTORY = 32;

function loadHistory() {
  const history = readJson(HISTORY_KEY, []);
  return Array.isArray(history) ? history : [];
}

function saveHistory(record) {
  const next = [
    record,
    ...loadHistory().filter((item) => item.packetId !== record.packetId),
  ].slice(0, MAX_HISTORY);
  writeJson(HISTORY_KEY, next);
}

class MockBleBus {
  constructor() {
    /** @type {Set<(record: object, meta: { replayed: boolean }) => void>} */
    this.listeners = new Set();
    this.channel =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL_NAME) : null;

    if (this.channel) {
      this.channel.addEventListener('message', (event) => {
        this.dispatch(event.data, { replayed: false });
      });
    } else if (typeof window !== 'undefined') {
      // Fallback for browsers without BroadcastChannel: react to history writes.
      window.addEventListener('storage', (event) => {
        if (event.key !== HISTORY_KEY || !event.newValue) return;
        try {
          const latest = JSON.parse(event.newValue)?.[0];
          if (latest) this.dispatch(latest, { replayed: false });
        } catch {
          // ignore corrupt storage
        }
      });
    }
  }

  /** @param {object} record */
  publish(record) {
    const enriched = {
      ...record,
      sentAt: record.sentAt ?? new Date().toISOString(),
      transport: 'mock-ble',
    };
    saveHistory(enriched);
    this.channel?.postMessage(enriched);
    this.dispatch(enriched, { replayed: false });
  }

  /**
   * @param {(record: object, meta: { replayed: boolean }) => void} listener
   * @returns {() => void} unsubscribe
   */
  subscribe(listener) {
    this.listeners.add(listener);
    let active = true;

    // Replay recent broadcasts (oldest first) so a relay tab opened after the
    // victim pressed SOS still captures the packets.
    const recent = loadHistory()
      .filter((record) => Date.now() - new Date(record.sentAt).getTime() < HISTORY_TTL_MS)
      .reverse();
    queueMicrotask(() => {
      if (!active) return;
      for (const record of recent) listener(record, { replayed: true });
    });

    return () => {
      active = false;
      this.listeners.delete(listener);
    };
  }

  dispatch(record, meta) {
    for (const listener of this.listeners) {
      try {
        listener(record, meta);
      } catch (error) {
        console.error('[mock-ble] listener failed', error);
      }
    }
  }
}

export const mockBle = new MockBleBus();
