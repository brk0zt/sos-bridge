import { useEffect, useState } from 'react';
import { estimateFloor, pressureToAltitudeM } from '@sos-bridge/protocol';
import { formatFloor, formatRelative } from '@sos-bridge/i18n';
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

export default function SensorPanel({
  fix,
  gpsStatus,
  onLocate,
  onManualFix,
  batteryPct,
  onBatteryChange,
  batterySupported,
  pressure,
  onPressureChange,
  altitudeM,
  onAltitudeChange,
  groundAltitudeM,
}) {
  const { t, locale } = useI18n();
  const [latDraft, setLatDraft] = useState('');
  const [lngDraft, setLngDraft] = useState('');

  useEffect(() => {
    setLatDraft(fix ? String(fix.lat) : '');
    setLngDraft(fix ? String(fix.lng) : '');
  }, [fix?.lat, fix?.lng]);

  const pressureValue = Number(pressure);
  let derivedAltitude = null;
  try {
    derivedAltitude = Math.round(pressureToAltitudeM(pressureValue));
  } catch {
    derivedAltitude = null;
  }

  const altitudeValue = altitudeM === '' ? null : Number(altitudeM);
  const floor =
    Number.isFinite(altitudeValue) && groundAltitudeM !== null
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
      <div className="sensor-block">
        <div className="sensor-head">
          <span className="field-label">{t('sensor.location')}</span>
          <span className={`sensor-status status-${gpsStatus}`}>
            {t(`sensor.${GPS_STATUS_KEY[gpsStatus] ?? 'gpsUnavailable'}`)}
          </span>
        </div>
        <button type="button" className="sensor-button" onClick={onLocate}>
          {gpsStatus === 'locating' ? t('sensor.locating') : t('sensor.locate')}
        </button>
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
        <p className="sensor-note">
          {fix ? (
            <>
              {fix.source === 'manual' ? t('sensor.fixManual') : t('sensor.fixCached')}
              {' · '}
              {fix.accuracy ? `${t('sensor.accuracy', { m: fix.accuracy })} · ` : ''}
              {formatRelative(fix.capturedAt, locale)}
            </>
          ) : (
            t('sensor.noCoords')
          )}
        </p>
      </div>

      <div className="sensor-block">
        <div className="sensor-head">
          <span className="field-label">{t('sensor.battery')}</span>
          <span className="sensor-status">
            {batterySupported ? t('sensor.deviceSensor') : t('sensor.manualValue')}
          </span>
        </div>
        <div className="battery-row">
          <input
            type="range"
            min="1"
            max="100"
            step="1"
            value={batteryPct}
            onChange={(event) => onBatteryChange(Number(event.target.value))}
            aria-label={t('sensor.batteryAria')}
          />
          <strong className={`mono ${batteryPct < 15 ? 'text-critical' : batteryPct < 40 ? 'text-injured' : ''}`}>
            {batteryPct}%
          </strong>
        </div>
        <p className="sensor-note">{t('sensor.batteryNote')}</p>
      </div>

      <div className="sensor-block">
        <div className="sensor-head">
          <span className="field-label">{t('sensor.barometer')}</span>
          <span className="sensor-status">{formatFloor(floor, t)}</span>
        </div>
        <div className="pressure-row">
          <label>
            <span>{t('sensor.pressure')}</span>
            <input
              type="number"
              inputMode="decimal"
              min="300"
              max="1100"
              step="0.1"
              value={pressure}
              onChange={(event) => {
                const next = event.target.value;
                onPressureChange(next);
                try {
                  onAltitudeChange(String(Math.round(pressureToAltitudeM(Number(next)))));
                } catch {
                  // keep the previous altitude until the value is valid
                }
              }}
            />
          </label>
          <span className="pressure-arrow" aria-hidden="true">→</span>
          <div className="pressure-derived">
            <span>{t('sensor.altitude')}</span>
            <strong className="mono">{derivedAltitude === null ? '—' : `${derivedAltitude} m`}</strong>
          </div>
        </div>
        <div className="altitude-row">
          <label>
            <span>{t('sensor.altitudeSent')}</span>
            <input
              type="number"
              inputMode="numeric"
              step="1"
              min="-500"
              max="9000"
              value={altitudeM}
              onChange={(event) => onAltitudeChange(event.target.value)}
              placeholder={t('sensor.noBarometer')}
            />
          </label>
          {fix?.altitude !== null && fix?.altitude !== undefined && (
            <button
              type="button"
              className="sensor-button compact"
              onClick={() => onAltitudeChange(String(fix.altitude))}
            >
              GPS {fix.altitude} m
            </button>
          )}
        </div>
        <p className="sensor-note">{t('sensor.groundRef', { m: groundAltitudeM })}</p>
      </div>
    </div>
  );
}
