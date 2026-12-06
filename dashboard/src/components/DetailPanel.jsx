import { useState } from 'react';
import { formatCoords, formatDateTime, formatFloor } from '@sos-bridge/i18n';
import { formatVictimCode, triageMeta } from '../format.js';
import { useI18n } from '../i18n.jsx';

export default function DetailPanel({ alert }) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!alert) {
    return (
      <section className="detail-panel panel detail-empty" aria-label={t('dashboard.detailAria')}>
        <div className="empty-icon" aria-hidden="true">⌖</div>
        <h2>{t('dashboard.selectAlert')}</h2>
        <p className="muted">{t('dashboard.selectAlertBody')}</p>
      </section>
    );
  }

  const triage = triageMeta(alert.triage, t);
  const battery = alert.batteryPct;
  const proximity = alert.relay.proximity;
  const proximityLabel = t(`proximity.${proximity?.key ?? 'unknown'}`);

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(alert, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={`detail-panel panel tone-${triage.tone}`} aria-label={t('dashboard.detailAria')}>
      <div className="detail-head">
        <span className={`triage-badge triage-${triage.tone}`}>
          <span className="triage-dot" />
          {triage.label}
        </span>
        <button type="button" className="ghost-button small" onClick={copyJson}>
          {copied ? t('dashboard.copied') : t('dashboard.copyJson')}
        </button>
      </div>

      <div className="detail-victim mono">{formatVictimCode(alert.victimId)}</div>
      <div className="detail-sub mono">
        {t('dashboard.packetLine', {
          id: alert.packetId,
          sealed: alert.envelopeBytes,
          payload: alert.payloadBytes,
        })}
      </div>

      <div className="detail-metrics">
        <div className="detail-metric">
          <span>{t('dashboard.bloodType')}</span>
          <strong>{alert.bloodType === 'unknown' ? t('common.unknown') : alert.bloodType}</strong>
        </div>
        <div className="detail-metric">
          <span>{t('dashboard.estimatedFloor')}</span>
          <strong>{formatFloor(alert.floorEstimate, t)}</strong>
          <em>{alert.altitudeM === null ? t('sensor.noBarometer') : `${alert.altitudeM} m`}</em>
        </div>
        <div className="detail-metric">
          <span>{t('dashboard.battery')}</span>
          <strong>{battery === null ? t('common.unknown') : `${battery}%`}</strong>
          {battery !== null && (
            <div className={`battery-track ${battery < 15 ? 'is-critical' : battery < 40 ? 'is-low' : ''}`}>
              <span style={{ width: `${Math.max(2, battery)}%` }} />
            </div>
          )}
        </div>
        <div className="detail-metric">
          <span>{t('dashboard.proximity')}</span>
          <strong>{proximityLabel}</strong>
          <em>{alert.relay.rssi === null ? t('dashboard.noRssi') : `${alert.relay.rssi} dBm`}</em>
        </div>
      </div>

      <div className="detail-section">
        <h3>{t('dashboard.location')}</h3>
        <p className="mono detail-line">{formatCoords(alert.lat, alert.lng, t)}</p>
        <p className="muted">
          {alert.hasGps ? t('dashboard.gpsCachedNote') : t('dashboard.noGpsNote')}
        </p>
      </div>

      <div className="detail-section">
        <h3>{t('dashboard.chronicConditions')}</h3>
        {alert.chronicConditions.length === 0 ? (
          <p className="muted">{t('dashboard.noneRecorded')}</p>
        ) : (
          <div className="chip-row">
            {alert.chronicConditions.map((condition) => (
              <span key={condition} className="chip chip-medical">
                {t(`conditions.${condition}`)}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="detail-section">
        <h3>{t('dashboard.relaySightings')}</h3>
        <ul className="sighting-list">
          {alert.sightings.map((sighting) => (
            <li key={sighting.relayId}>
              <span className="mono">{sighting.relayId}</span>
              <span className="mono">
                {t('dashboard.sightingMeta', {
                  rssi: sighting.rssi ?? '—',
                  distance: sighting.distanceM ?? '—',
                  hop: sighting.hopCount,
                })}
              </span>
            </li>
          ))}
        </ul>
        <p className="muted tiny">{t('dashboard.rssiNote')}</p>
      </div>

      <div className="detail-section detail-times">
        <div>
          <span>{t('dashboard.created')}</span>
          <strong className="mono">{formatDateTime(alert.createdAt, locale)}</strong>
        </div>
        <div>
          <span>{t('dashboard.received')}</span>
          <strong className="mono">{formatDateTime(alert.receivedAt, locale)}</strong>
        </div>
        <div>
          <span>{t('dashboard.triageKey')}</span>
          <strong className="mono">{alert.sosKey}</strong>
        </div>
      </div>
    </section>
  );
}
