import { useMemo } from 'react';
import { formatCoords } from '@sos-bridge/i18n';
import { triageMeta } from '../format.js';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

const WIDTH = 100;
const HEIGHT = 62;
const PAD_X = 7;
const PAD_Y = 9;

export default function IncidentMap({ alerts, selectedId, onSelect }) {
  const { t } = useI18n();
  const points = useMemo(
    () => alerts.filter((alert) => alert.hasGps && Number.isFinite(alert.lat) && Number.isFinite(alert.lng)),
    [alerts],
  );
  const withoutGps = alerts.length - points.length;

  const projection = useMemo(() => {
    if (points.length === 0) return null;
    const lats = points.map((alert) => alert.lat);
    const lngs = points.map((alert) => alert.lng);
    let minLat = Math.min(...lats);
    let maxLat = Math.max(...lats);
    let minLng = Math.min(...lngs);
    let maxLng = Math.max(...lngs);

    const minSpan = 0.0012;
    if (maxLat - minLat < minSpan) {
      const mid = (maxLat + minLat) / 2;
      minLat = mid - minSpan / 2;
      maxLat = mid + minSpan / 2;
    }
    if (maxLng - minLng < minSpan) {
      const mid = (maxLng + minLng) / 2;
      minLng = mid - minSpan / 2;
      maxLng = mid + minSpan / 2;
    }

    return (lat, lng) => ({
      x: PAD_X + ((lng - minLng) / (maxLng - minLng)) * (WIDTH - PAD_X * 2),
      y: HEIGHT - PAD_Y - ((lat - minLat) / (maxLat - minLat)) * (HEIGHT - PAD_Y * 2),
    });
  }, [points]);

  return (
    <section className="map-panel panel" aria-label={t('dashboard.mapAria')}>
      <div className="panel-heading">
        <span className="section-mark" title={t('dashboard.incidentMap')}>
          <Icon name="map" size={18} />
        </span>
        <span className="sr-only">{t('dashboard.incidentMap')}</span>
        <span className="panel-meta mono">
          {t('dashboard.located', { count: points.length })}
          {withoutGps > 0 ? ` · ${t('dashboard.noGpsCount', { count: withoutGps })}` : ''}
        </span>
      </div>

      <div className="map-frame">
        {points.length === 0 ? (
          <div className="map-empty">
            <span className="map-empty-ring" aria-hidden="true" />
            <p>{t('dashboard.noGeoAlerts')}</p>
            <p className="muted">{t('dashboard.noGeoBody')}</p>
          </div>
        ) : (
          <svg
            className="incident-map"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={t('dashboard.mapAriaCount', { count: points.length })}
          >
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(122, 152, 190, 0.12)" strokeWidth="0.2" />
              </pattern>
              <radialGradient id="map-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(91, 157, 255, 0.18)" />
                <stop offset="100%" stopColor="rgba(91, 157, 255, 0)" />
              </radialGradient>
            </defs>

            <rect width={WIDTH} height={HEIGHT} fill="#0a0f17" rx="2.5" />
            <rect width={WIDTH} height={HEIGHT} fill="url(#grid)" rx="2.5" />
            <circle cx={WIDTH / 2} cy={HEIGHT / 2} r="26" fill="url(#map-glow)" />

            <g className="map-rings" aria-hidden="true">
              <circle cx={WIDTH / 2} cy={HEIGHT / 2} r="12" />
              <circle cx={WIDTH / 2} cy={HEIGHT / 2} r="22" />
              <circle cx={WIDTH / 2} cy={HEIGHT / 2} r="32" />
              <path d={`M ${WIDTH / 2} 4 V ${HEIGHT - 4}`} />
              <path d={`M 4 ${HEIGHT / 2} H ${WIDTH - 4}`} />
            </g>

            <text x={WIDTH / 2} y="6.5" textAnchor="middle" className="map-compass">N</text>

            {points.map((alert) => {
              const position = projection(alert.lat, alert.lng);
              const triage = triageMeta(alert.triage, t);
              const selected = alert.sosKey === selectedId;
              return (
                <g
                  key={alert.sosKey}
                  className={`map-marker marker-${triage.tone} ${selected ? 'is-selected' : ''}`}
                  transform={`translate(${position.x} ${position.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={t('dashboard.markerAria', {
                    triage: triage.label,
                    id: alert.victimId,
                    coords: formatCoords(alert.lat, alert.lng, t),
                  })}
                  onClick={() => onSelect(alert.sosKey)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(alert.sosKey);
                    }
                  }}
                >
                  <title>
                    {triage.label} · {alert.victimId} · {formatCoords(alert.lat, alert.lng, t)}
                  </title>
                  {alert.triage === 'critical' && <circle className="marker-pulse" r="3.1" />}
                  {selected && <circle className="marker-halo" r="3.4" />}
                  <circle className="marker-core" r={alert.triage === 'critical' ? 1.5 : 1.15} />
                </g>
              );
            })}
          </svg>
        )}

        <div className="map-legend" aria-hidden="true">
          <span className="legend-item"><i className="dot-critical" /> {t('triage.critical')}</span>
          <span className="legend-item"><i className="dot-injured" /> {t('triage.injured')}</span>
          <span className="legend-item"><i className="dot-conscious" /> {t('triage.conscious')}</span>
        </div>
      </div>
    </section>
  );
}
