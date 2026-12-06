import { formatClock } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

export default function ActivityFeed({ items }) {
  const { t, locale } = useI18n();

  return (
    <section className="activity-panel panel" aria-label={t('dashboard.activity')}>
      <div className="panel-heading">
        <h2>{t('dashboard.activity')}</h2>
        <span className="panel-meta mono">{t('dashboard.liveTag')}</span>
      </div>
      {items.length === 0 ? (
        <p className="muted small">{t('dashboard.waitingIngest')}</p>
      ) : (
        <ul className="activity-list">
          {items.map((item) => (
            <li key={item.id} className={`activity-item tone-text-${item.tone ?? 'info'}`}>
              <span className="activity-dot" aria-hidden="true" />
              <span className="activity-text">
                {item.key ? t(item.key, item.vars) : item.text}
              </span>
              <span className="activity-time mono">
                {formatClock(new Date(item.at), locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
