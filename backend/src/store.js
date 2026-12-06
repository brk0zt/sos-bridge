/**
 * In-memory alert store with append-only JSONL persistence.
 *
 * Alerts are deduplicated by a logical SOS key (`victimId:createdAt`), so a
 * victim re-broadcasting, or several relays forwarding the same packet,
 * collapse into one alert with multiple sightings.
 */
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import fsp from 'node:fs/promises';

const MAX_ALERTS = 5000;
const MAX_FAILURES = 25;

function sortAlerts(a, b) {
  if (b.triageRank !== a.triageRank) return b.triageRank - a.triageRank;
  if (a.createdAtEpoch !== b.createdAtEpoch) return a.createdAtEpoch - b.createdAtEpoch;
  return a.receivedAt.localeCompare(b.receivedAt);
}

export class AlertStore extends EventEmitter {
  /**
   * @param {{ filePath?: string|null, now?: () => number, maxAlerts?: number }} [options]
   */
  constructor(options = {}) {
    super();
    this.filePath = options.filePath ?? null;
    this.now = options.now ?? Date.now;
    this.maxAlerts = options.maxAlerts ?? MAX_ALERTS;

    /** @type {Map<string, object>} */
    this.alerts = new Map();
    /** @type {Map<string, object>} */
    this.relays = new Map();
    /** @type {object[]} */
    this.failures = [];
    this.counters = {
      packetsReceived: 0,
      decrypted: 0,
      duplicates: 0,
      failed: 0,
      lastIngestAt: null,
    };
    this.restoreSkipped = 0;
  }

  /** Load previously persisted alerts (best effort). */
  async init() {
    if (!this.filePath || !fs.existsSync(this.filePath)) return this;
    const text = await fsp.readFile(this.filePath, 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const alert = JSON.parse(line);
        if (!alert?.id || !alert?.sosKey) throw new Error('missing id');
        this.alerts.set(alert.sosKey, alert);
      } catch {
        this.restoreSkipped += 1;
      }
    }
    this.counters.decrypted = this.alerts.size;
    return this;
  }

  /** @param {object} alert */
  persist(alert) {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(this.filePath.replace(/[\\/][^\\/]+$/, ''), { recursive: true });
      fs.appendFileSync(this.filePath, `${JSON.stringify(alert)}\n`, 'utf8');
    } catch (error) {
      this.emit('persist.error', error);
    }
  }

  /**
   * Insert an alert or merge a new sighting into an existing one.
   * @param {object} alert
   * @returns {{ duplicate: boolean, alert: object }}
   */
  addAlert(alert) {
    const existing = this.alerts.get(alert.sosKey);
    if (existing) {
      const sighting = alert.sightings?.[0];
      if (sighting && !existing.sightings.some((s) => s.relayId === sighting.relayId)) {
        existing.sightings.push(sighting);
      }
      if (sighting && (existing.relay.rssi === null || sighting.rssi > existing.relay.rssi)) {
        existing.relay = alert.relay;
        existing.packetId = alert.packetId;
      }
      this.emit('alert.updated', existing);
      return { duplicate: true, alert: existing };
    }

    this.alerts.set(alert.sosKey, alert);
    if (this.alerts.size > this.maxAlerts) {
      const oldest = [...this.alerts.values()].sort((a, b) =>
        a.receivedAt.localeCompare(b.receivedAt),
      )[0];
      this.alerts.delete(oldest.sosKey);
    }
    this.persist(alert);
    this.emit('alert.created', alert);
    return { duplicate: false, alert };
  }

  /**
   * @param {{ relayId: string, at: string, rssi?: number|null, packets?: number }} relay
   */
  registerRelay(relay) {
    const existing = this.relays.get(relay.relayId) ?? {
      relayId: relay.relayId,
      firstSeen: relay.at,
      lastSeen: relay.at,
      packets: 0,
      bestRssi: null,
    };
    existing.lastSeen = relay.at;
    existing.packets += relay.packets ?? 1;
    if (typeof relay.rssi === 'number') {
      existing.bestRssi =
        existing.bestRssi === null ? relay.rssi : Math.max(existing.bestRssi, relay.rssi);
    }
    this.relays.set(relay.relayId, existing);
    this.emit('relay.seen', existing);
    return existing;
  }

  /** @param {'decrypted'|'duplicate'|'failed'} outcome */
  notePacket(outcome) {
    this.counters.packetsReceived += 1;
    if (outcome === 'decrypted') this.counters.decrypted += 1;
    if (outcome === 'duplicate') this.counters.duplicates += 1;
    if (outcome === 'failed') this.counters.failed += 1;
    this.counters.lastIngestAt = new Date(this.now()).toISOString();
  }

  /** @param {{ packetId?: string, relayId?: string, code: string, message: string }} failure */
  recordFailure(failure) {
    const entry = { ...failure, at: new Date(this.now()).toISOString() };
    this.failures.unshift(entry);
    if (this.failures.length > MAX_FAILURES) this.failures.length = MAX_FAILURES;
    this.emit('ingest.failure', entry);
    return entry;
  }

  /**
   * @param {{ triage?: string, bloodType?: string, condition?: string, search?: string, limit?: number }} [filters]
   */
  listAlerts(filters = {}) {
    const search = filters.search?.trim().toLowerCase();
    const alerts = [...this.alerts.values()]
      .filter((alert) => !filters.triage || alert.triage === filters.triage)
      .filter((alert) => !filters.bloodType || alert.bloodType === filters.bloodType)
      .filter(
        (alert) =>
          !filters.condition || alert.chronicConditions.includes(filters.condition),
      )
      .filter((alert) => {
        if (!search) return true;
        return (
          alert.victimId.includes(search) ||
          alert.relay.relayId.toLowerCase().includes(search) ||
          alert.victimTag.includes(search)
        );
      })
      .sort(sortAlerts);
    const limit = Math.max(1, Math.min(filters.limit ?? 500, 1000));
    return alerts.slice(0, limit);
  }

  /** @param {string} sosKey */
  getAlert(sosKey) {
    return this.alerts.get(sosKey) ?? null;
  }

  stats() {
    const alerts = [...this.alerts.values()];
    const byTriage = { critical: 0, injured: 0, conscious: 0 };
    let batterySum = 0;
    let batteryCount = 0;
    for (const alert of alerts) {
      byTriage[alert.triage] += 1;
      if (typeof alert.batteryPct === 'number') {
        batterySum += alert.batteryPct;
        batteryCount += 1;
      }
    }
    return {
      generatedAt: new Date(this.now()).toISOString(),
      alerts: {
        total: alerts.length,
        byTriage,
        withGps: alerts.filter((alert) => alert.hasGps).length,
        avgBatteryPct: batteryCount ? Math.round(batterySum / batteryCount) : null,
      },
      packets: { ...this.counters },
      relays: [...this.relays.values()].sort((a, b) => a.relayId.localeCompare(b.relayId)),
      failures: this.failures.slice(0, 10),
      restoreSkipped: this.restoreSkipped,
    };
  }

  async reset() {
    this.alerts.clear();
    this.relays.clear();
    this.failures = [];
    this.counters = {
      packetsReceived: 0,
      decrypted: 0,
      duplicates: 0,
      failed: 0,
      lastIngestAt: null,
    };
    this.restoreSkipped = 0;
    if (this.filePath && fs.existsSync(this.filePath)) {
      await fsp.rm(this.filePath, { force: true });
    }
    this.emit('store.reset', { at: new Date(this.now()).toISOString() });
  }
}
