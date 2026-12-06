import { useEffect, useRef, useState } from 'react';
import { estimateFloor } from '@sos-bridge/protocol';
import { formatCoords, formatFloor, formatRelative } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import PinMap, { DEFAULT_CENTER } from './PinMap.jsx';
import { reverseGeocode, searchAddress } from '../lib/geocode.js';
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
  batterySupported,
  altitudeM,
  altitudeSource,
  groundAltitudeM,
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingPick, setPendingPick] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const abortRef = useRef(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      try {
        setResults(await searchAddress(q, locale, controller.signal));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, locale]);

  function pickResult(result) {
    setQuery('');
    setResults([]);
    onManualFix(result.lat, result.lng, { address: result.label });
  }

  async function confirmPick() {
    if (!pendingPick || confirming) return;
    setConfirming(true);
    try {
      const address = await reverseGeocode(pendingPick[0], pendingPick[1], locale).catch(() => null);
      onManualFix(pendingPick[0], pendingPick[1], address ? { address } : {});
      setPickerOpen(false);
      setPendingPick(null);
    } finally {
      setConfirming(false);
    }
  }

  const altitudeValue = Number.isFinite(altitudeM) ? altitudeM : null;
  const floor =
    altitudeValue !== null && groundAltitudeM !== null
      ? estimateFloor(altitudeValue, groundAltitudeM)
      : null;

  const showResults = query.trim().length >= 3;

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
          {fix?.address ? `${fix.address} · ` : ''}
          {fix?.accuracy ? `${t('sensor.accuracy', { m: fix.accuracy })} · ` : ''}
          {fix?.capturedAt ? formatRelative(fix.capturedAt, locale) : t('sensor.noCoords')}
        </p>

        <div className="address-search">
          <Icon name="search" size={14} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('sensor.searchAddress')}
            aria-label={t('sensor.searchAddress')}
          />
        </div>

        {showResults && results.length > 0 && (
          <ul className="address-results">
            {results.map((result) => (
              <li key={`${result.lat},${result.lng}`}>
                <button type="button" onClick={() => pickResult(result)}>
                  {result.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        {showResults && !searching && results.length === 0 && (
          <p className="sensor-note">{t('sensor.noResults')}</p>
        )}

        <button
          type="button"
          className="location-map-toggle"
          onClick={() => setPickerOpen((value) => !value)}
          aria-expanded={pickerOpen}
        >
          <Icon name="map" size={15} />
          {t('sensor.pickOnMap')}
        </button>

        {pickerOpen && (
          <div className="location-picker">
            <p className="sensor-note">{t('sensor.mapTapHint')}</p>
            <PinMap
              picked={pendingPick}
              onPick={setPendingPick}
              center={fix ? [fix.lat, fix.lng] : DEFAULT_CENTER}
              zoom={fix ? 15 : 11}
              height={180}
            />
            <div className="picker-actions">
              <button
                type="button"
                className="relay-primary"
                onClick={confirmPick}
                disabled={!pendingPick || confirming}
              >
                {confirming ? '…' : t('sensor.usePoint')}
              </button>
              <button
                type="button"
                className="relay-ghost"
                onClick={() => {
                  setPickerOpen(false);
                  setPendingPick(null);
                }}
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="sensor-block">
        <header className="sensor-head">
          <span className="section-mark" title={t('sensor.battery')}>
            <Icon name="battery" size={17} />
          </span>
          <span className="sr-only">{t('sensor.battery')}</span>
          <span className="sensor-status">
            {batterySupported ? t('sensor.deviceSensor') : t('common.none')}
          </span>
          <strong
            className={`sensor-badge mono ${batteryPct < 15 ? 'is-critical' : batteryPct < 40 ? 'is-low' : ''}`}
          >
            {Number.isFinite(batteryPct) ? `${Math.round(batteryPct)}%` : '—'}
          </strong>
        </header>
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
