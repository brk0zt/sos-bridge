import { formatRelative } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

const STATUS_KEY = {
  receiving: 'statusReceiving',
  queued: 'statusQueued',
  forwarded: 'statusForwarded',
};

export default function CaptureList({ packets, now }) {
  const { t, locale } = useI18n();

  return (
    <section className="card capture-card" aria-label={t('relay.capturesAria')}>
      <div className="card-head">
        <span className="section-mark" title={t('relay.bleCaptures')}>
          <Icon name="radio" size={18} />
        </span>
        <span className="sr-only">{t('relay.bleCaptures')}</span>
        <span className="pill pill-scan">
          <span className="scan-dot" />
          {t('relay.scanning')}
        </span>
      </div>

      {packets.length === 0 ? (
        <div className="relay-empty">
          <span className="relay-empty-radar" aria-hidden="true" />
          <p>{t('relay.listening')}</p>
          <p className="muted">{t('relay.emptyHint')}</p>
        </div>
      ) : (
        <ul className="capture-list">
          {packets.map((packet) => {
            const progress = packet.count
              ? Math.round((packet.progress / packet.count) * 100)
              : 0;
            return (
              <li key={packet.packetId} className={`capture-row is-${packet.status}`}>
                <div className="capture-top">
                  <span className="mono">{packet.packetId}</span>
                  <span className={`capture-status status-${packet.status}`}>
                    {t(`relay.${STATUS_KEY[packet.status] ?? 'statusQueued'}`)}
                  </span>
                  <span className="capture-time">
                    {formatRelative(packet.heardAt, locale, now)}
                  </span>
                </div>
                <div className="capture-meta mono">
                  <span>
                    {t('relay.tag')} {packet.tag}
                  </span>
                  <span>{packet.rssi} dBm</span>
                  <span>{packet.distanceM ? `~${Math.round(packet.distanceM)} m` : '—'}</span>
                  <span>{packet.envelopeBytes ?? 91} B</span>
                </div>
                <div
                  className="chunk-progress"
                  aria-label={t('relay.chunkAria', {
                    progress: packet.progress,
                    count: packet.count,
                  })}
                >
                  <span style={{ width: `${Math.max(4, progress)}%` }} />
                </div>
                <div className="chunk-label mono">
                  {t('relay.chunks', { progress: packet.progress, count: packet.count })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
