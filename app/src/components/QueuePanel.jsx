import { formatClock, formatRelative } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function QueuePanel({
  queue,
  batches,
  queueBytes,
  sending,
  online,
  error,
  onFlush,
  onClear,
}) {
  const { t, locale } = useI18n();
  const pending = queue.length;

  return (
    <section className="card queue-card" aria-label={t('relay.queueAria')}>
      <div className="card-head">
        <span className="section-mark" title={t('relay.offlineQueue')}>
          <Icon name="queue" size={18} />
        </span>
        <span className="sr-only">{t('relay.offlineQueue')}</span>
        <span className={`pill ${pending ? 'pill-warn' : ''}`}>
          {t(pending === 1 ? 'relay.queueCountOne' : 'relay.queueCountMany', {
            count: pending,
            bytes: queueBytes,
          })}
        </span>
      </div>

      {queue.length === 0 ? (
        <p className="muted queue-empty">{t('relay.queueEmpty')}</p>
      ) : (
        <ul className="queue-list">
          {queue.map((item) => (
            <li key={item.packetId} className="queue-row">
              <span className="queue-id mono">{item.packetId}</span>
              <span className="mono queue-rssi">{item.rssi} dBm</span>
              <span className="queue-age">{formatRelative(item.queuedAt, locale)}</span>
              <span className="queue-attempts mono">
                {item.attempts ? t('relay.retry', { count: item.attempts }) : t('common.ready')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="relay-error" role="alert">
          {typeof error === 'string' ? error : t(error.key, error.vars)}
        </p>
      )}

      <div className="queue-actions">
        <button
          type="button"
          className="relay-primary"
          onClick={onFlush}
          disabled={!online || sending || pending === 0}
        >
          {sending ? t('relay.forwardingNow') : t('relay.sendNow')}
        </button>
        <button
          type="button"
          className="relay-ghost"
          onClick={onClear}
          disabled={pending === 0 || sending}
        >
          {t('relay.dropQueue')}
        </button>
      </div>

      <p className="sensor-note">
        {online ? t('relay.linkOnlineNote') : t('relay.linkOfflineNote')}
      </p>

      {batches.length > 0 && (
        <div className="batch-log">
          <span className="field-label">{t('relay.forwardingLog')}</span>
          <ul>
            {batches.map((batch) => (
              <li key={batch.id} className="mono">
                <span>{formatClock(batch.at, locale)}</span>
                <span>
                  {batch.count} {t('relay.pkt')}
                </span>
                <span className="text-conscious">
                  {t('relay.alertsAdded', { count: batch.decrypted })}
                </span>
                <span>{t('relay.dup', { count: batch.duplicates })}</span>
                <span className={batch.failed ? 'text-critical' : ''}>
                  {t('relay.failed', { count: batch.failed })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
