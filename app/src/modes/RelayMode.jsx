import { useState } from 'react';
import CaptureList from '../components/CaptureList.jsx';
import LinkToggle from '../components/LinkToggle.jsx';
import PinMap from '../components/PinMap.jsx';
import QueuePanel from '../components/QueuePanel.jsx';
import Icon from '../components/Icon.jsx';
import { useRelayStation } from '../hooks/useRelayStation.js';
import { formatDistance } from '@sos-bridge/protocol';
import { formatClock, formatCoords } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

const STAT_DEFS = [
  { key: 'captures', icon: 'radio' },
  { key: 'inQueue', icon: 'queue' },
  { key: 'forwarded', icon: 'satellite' },
  { key: 'decryptedByUs', icon: 'shield' },
];

export default function RelayMode({ now }) {
  const [online, setOnline] = useState(true);
  const station = useRelayStation({ online });
  const { t, locale } = useI18n();

  const located = station.packets.filter(
    (packet) => Number.isFinite(packet.lat) && Number.isFinite(packet.lng),
  );
  const statValues = {
    captures: station.packets.length,
    inQueue: station.queue.length,
    forwarded: station.batches.reduce((sum, batch) => sum + batch.count, 0),
    decryptedByUs: 0,
  };

  return (
    <div className="mode-view relay-view">
      <header className="mode-head">
        <div>
          <span className="eyebrow">{t('relay.eyebrow')}</span>
          <h1>{t('relay.title')}</h1>
        </div>
        <div className="node-id">
          <span>{t('relay.node')}</span>
          <strong className="mono">{station.relayId}</strong>
        </div>
      </header>

      <div className="relay-grid">
        <div className="relay-main">
          <LinkToggle online={online} onChange={setOnline} />
          <CaptureList packets={station.packets} now={now} />
          <QueuePanel
            queue={station.queue}
            batches={station.batches}
            queueBytes={station.queueBytes}
            sending={station.sending}
            online={online}
            error={station.error}
            onFlush={station.flush}
            onClear={station.clearQueue}
          />
        </div>

        <aside className="relay-side">
          {located.length > 0 && (
            <section className="card relay-map-card">
              <div className="card-head">
                <span className="section-mark" title={t('relay.locations')}>
                  <Icon name="map" size={18} />
                </span>
                <span className="sr-only">{t('relay.locations')}</span>
              </div>
              <PinMap
                points={located.map((packet) => ({
                  key: packet.packetId,
                  lat: packet.lat,
                  lng: packet.lng,
                  tone: 'pin',
                  title: `${packet.packetId} · ${formatCoords(packet.lat, packet.lng, t)}`,
                }))}
                height={190}
              />
            </section>
          )}

          <section className="card relay-stat-card">
            <div className="card-head">
              <span className="section-mark" title={t('relay.bridgeStatus')}>
                <Icon name="satellite" size={18} />
              </span>
              <span className="sr-only">{t('relay.bridgeStatus')}</span>
              <span className="pill pill-scan">
                <span className="scan-dot" />
                {t('relay.scanning')}
              </span>
            </div>
            <div className="relay-stats">
              {STAT_DEFS.map((stat) => (
                <div key={stat.key} title={t(`relay.${stat.key}`)}>
                  <Icon name={stat.icon} size={15} />
                  <strong className="mono">{statValues[stat.key]}</strong>
                </div>
              ))}
            </div>
            <p className="sensor-note">
              {station.batches[0]
                ? t('relay.lastFlushAt', {
                    time: formatClock(station.batches[0].at, locale),
                  })
                : t('relay.lastFlushNever')}
              {' · '}
              {t('relay.nearest', {
                distance: station.packets[0]?.distanceM
                  ? formatDistance(station.packets[0].distanceM)
                  : '—',
              })}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
