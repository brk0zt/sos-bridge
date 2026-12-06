import AlertCard from './AlertCard.jsx';
import { useI18n } from '../i18n.jsx';

export default function AlertList({ alerts, selectedId, onSelect, now, total }) {
  const { t } = useI18n();

  return (
    <section className="alert-panel" aria-label={t('dashboard.alertsAria')}>
      <div className="panel-heading">
        <h2>{t('dashboard.priorityQueue')}</h2>
        <span className="panel-meta mono">{alerts.length}/{total}</span>
      </div>

      <div className="alert-scroll">
        {alerts.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">◎</div>
            <p>{t('dashboard.noMatch')}</p>
            <p className="muted">
              {total === 0 ? t('dashboard.emptyNoAlerts') : t('dashboard.emptyFilters')}
            </p>
          </div>
        ) : (
          alerts.map((alert) => (
            <AlertCard
              key={alert.sosKey}
              alert={alert}
              selected={alert.sosKey === selectedId}
              onSelect={onSelect}
              now={now}
            />
          ))
        )}
      </div>
    </section>
  );
}
