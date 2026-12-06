import { useEffect, useState } from 'react';
import { estimateFloor } from '@sos-bridge/protocol';
import { formatCoords, formatFloor, formatRelative } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

const GPS_STATUS_KEY = {
  idle: 'gpsIdle',
  locating: 'gpsLocating',
  ok: 'gpsOk',
  cached: 'gpsCached',
  manual: 'gpsManual',
  denied: 'gpsDenied',
  unavailable: 'gpsUnavailable',
};

const ALTITUDE_SOURCE_KEY = {
  gps: 'altitudeAuto',
  sensor: 'altitudeSensor',
  ground: 'groundRef',
};

export default function SensorPanel({
  fix,
  gpsStatus,
  onLocate,
  onManualFix,
  batteryPct,
  onBatteryChange,
  batterySupported,
  altitudeM,
  altitudeSource,
  groundAltitudeM,
}) {
  const { t, locale } = useI18n();
  const [latDraft, setLatDraft] = useState('');
  const [lngDraft, setLngDraft] = useState('');

  useEffect(() => {
    setLatDraft(fix ? String(fix.lat) : '');
    setLngDraft(fix ? String(fix.lng) : '');
  }, [fix?.lat, fix?.lng]);

  const altitudeValue = Number.isFinite(altitudeM) ? altitudeM : null;
  const floor =
    altitudeValue !== null && groundAltitudeM !== null
      ? estimateFloor(altitudeValue, groundAltitudeM)
      : null;

  function commitManual() {
    const lat = Number(latDraft);
    const lng = Number(lngDraft);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      onManualFix(Number(lat.toFixed(7)), Number(lng.toFixed(7)));
    }
  }

  return (
    <div className="sensor-panel">
      <section className="sensor-block">
        <header className="sensor-head">
          <span className="section-mark" title={t('sensor.location')}>
            <Icon name={fix ? 'pin' : 'pinOff'} size={17} />
          </span>
          <span className="sr-only">{t('sensor.location')}</span>
          <span className={`sensor-status status-${gpsStatus}`}>
            {t(`sensor.${GPS_STATUS_KEY[gpsStatus] ?? 'gpsUnavailable'}`)}
          </span>
          <button
            type="button"
            className="icon-button"
            onClick={onLocate}
            title={t('sensor.refresh')}
            aria-label={t('sensor.refresh')}
          >
            <Icon name="refresh" size={16} />
          </button>
        </header>

        <p className="sensor-value mono">{formatCoords(fix?.lat ?? null, fix?.lng ?? null, t)}</p>
        <p className="sensor-note">
          {fix?.accuracy ? `${t('sensor.accuracy', { m: fix.accuracy })} · ` : ''}
          {fix?.capturedAt ? formatRelative(fix.capturedAt, locale) : t('sensor.noCoords')}
        </p>

        <details className="sensor-details">
          <summary>
            <Icon name="pencil" size={13} />
            {t('sensor.details')}
          </summary>
          <div className="coord-row">
            <label>
              <span>{t('sensor.latitude')}</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.0000001"
                value={latDraft}
                onChange={(event) => setLatDraft(event.target.value)}
                onBlur={commitManual}
                placeholder="37.5753"
              />
            </label>
            <label>
              <span>{t('sensor.longitude')}</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.0000001"
                value={lngDraft}
                onChange={(event) => setLngDraft(event.target.value)}
                onBlur={commitManual}
                placeholder="37.3229"
              />
            </label>
          </div>
        </details>
      </section>

      <section className="sensor-block">
        <header className="sensor-head">
          <span className="section-mark" title={t('sensor.battery')}>
            <Icon name="battery" size={17} />
          </span>
          <span className="sr-only">{t('sensor.battery')}</span>
          <span className="sensor-status">
            {batterySupported ? t('sensor.deviceSensor') : t('sensor.manualValue')}
          </span>
          <strong
            className={`sensor-badge mono ${batteryPct < 15 ? 'is-critical' : batteryPct < 40 ? 'is-low' : ''}`}
          >
            {batteryPct}%
          </strong>
        </header>
        <input
          type="range"
          min="1"
          max="100"
          step="1"
          value={batteryPct}
          onChange={(event) => onBatteryChange(Number(event.target.value))}
          aria-label={t('sensor.batteryAria')}
        />
      </section>

      <section className="sensor-block">
        <header className="sensor-head">
          <span className="section-mark" title={t('sensor.altitude')}>
            <Icon name="altitude" size={17} />
          </span>
          <span className="sr-only">{t('sensor.altitude')}</span>
          <span className="sensor-status">{formatFloor(floor, t)}</span>
          <strong className="sensor-badge mono">
            {altitudeValue === null ? '—' : `${Math.round(altitudeValue)} m`}
          </strong>
        </header>
        <p className="sensor-note">
          {altitudeValue === null
            ? t('sensor.altitudeUnknown')
            : t(`sensor.${ALTITUDE_SOURCE_KEY[altitudeSource] ?? 'altitudeUnknown'}`, {
                m: groundAltitudeM ?? '—',
              })}
        </p>
      </section>
    </div>
  );
}
