import { formatFloor, formatRelative } from '@sos-bridge/i18n';
import {
  formatVictimCode,
  triageMeta,
} from '../format.js';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function AlertCard({ alert, selected, onSelect, now }) {
  const { t, locale } = useI18n();
  const triage = triageMeta(alert.triage, t);
  const battery = alert.batteryPct;
  const batteryTone = battery === null ? '' : battery < 15 ? 'battery-critical' : battery < 40 ? 'battery-low' : '';
  const proximity = alert.relay.proximity;
  const proximityLabel = t(`proximity.${proximity?.key ?? 'unknown'}`);

  return (
    <button
      type="button"
      className={`alert-card tone-${triage.tone} ${selected ? 'is-selected' : ''}`}
      onClick={() => onSelect(alert.sosKey)}
      aria-pressed={selected}
      aria-label={t('dashboard.alertAria', {
        triage: triage.label,
        victim: formatVictimCode(alert.victimId),
      })}
    >
      <div className="alert-card-top">
        <span className={`triage-badge triage-${triage.tone}`}>
          <span className="triage-dot" />
          {triage.label}
        </span>
        <span className="alert-age">{formatRelative(alert.receivedAt, locale, now)}</span>
      </div>

      <div className="alert-victim mono">{formatVictimCode(alert.victimId)}</div>

      <div className="alert-facts">
        <span title={t('dashboard.blood')}>
          <em>
            <Icon name="droplet" size={12} />
            <span className="sr-only">{t('dashboard.blood')}</span>
          </em>
          <b>{alert.bloodType === 'unknown' ? t('common.unknown') : alert.bloodType}</b>
        </span>
        <span className={batteryTone} title={t('dashboard.battery')}>
          <em>
            <Icon name="battery" size={12} />
            <span className="sr-only">{t('dashboard.battery')}</span>
          </em>
          <b>{battery === null ? '—' : `${battery}%`}</b>
        </span>
        <span title={t('dashboard.floor')}>
          <em>
            <Icon name="floor" size={12} />
            <span className="sr-only">{t('dashboard.floor')}</span>
          </em>
          <b>{formatFloor(alert.floorEstimate, t)}</b>
        </span>
      </div>

      {alert.chronicConditions.length > 0 && (
        <div className="chip-row">
          {alert.chronicConditions.map((condition) => (
            <span key={condition} className="chip chip-medical">
              {t(`conditions.${condition}`)}
            </span>
          ))}
        </div>
      )}

      <div className="alert-card-foot">
        <span className="mono">
          {t('dashboard.relayFoot', {
            relay: alert.relay.relayId,
            rssi: alert.relay.rssi ?? '—',
            proximity: proximityLabel,
          })}
        </span>
        <span>
          {alert.sightings?.length > 1
            ? t('dashboard.relaysCountMany', { count: alert.sightings.length })
            : t('dashboard.relaysCountOne')}
        </span>
      </div>
    </button>
  );
}
