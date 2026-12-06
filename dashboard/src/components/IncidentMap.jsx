import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatCoords } from '@sos-bridge/i18n';
import { triageMeta } from '../format.js';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const CARTO = 'https://{s}.basemaps.cartocdn.com';
const SATELLITE = `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`;
const SATELLITE_LABELS = `${CARTO}/light_only_labels/{z}/{x}/{y}{r}.png`;
const STREETS = `${CARTO}/rastertiles/voyager/{z}/{x}/{y}{r}.png`;

const ESRI_ATTRIBUTION = 'Esri, Maxar, Earthstar Geographics, and the GIS User Community';
const OSM_ATTRIBUTION = '© OpenStreetMap contributors © CARTO';

function pinHtml(tone, critical, selected) {
  const pulse = critical ? '<circle class="pin-pulse" cx="12" cy="12" r="11" />' : '';
  const halo = selected ? '<circle class="pin-halo" cx="12" cy="12" r="13.5" />' : '';
  return `<svg class="sos-pin marker-${tone} ${selected ? 'is-selected' : ''}" viewBox="0 0 24 32" aria-hidden="true">${pulse}${halo}<path class="pin-body" d="M12 1.6C6.3 1.6 1.6 6.3 1.6 12c0 7.1 10.4 18.4 10.4 18.4S22.4 19.1 22.4 12C22.4 6.3 17.7 1.6 12 1.6z"/><circle class="pin-hole" cx="12" cy="12" r="3.6"/></svg>`;
}

export default function IncidentMap({ alerts, selectedId, onSelect }) {
  const { t } = useI18n();
  const points = useMemo(
    () => alerts.filter((alert) => alert.hasGps && Number.isFinite(alert.lat) && Number.isFinite(alert.lng)),
    [alerts],
  );
  const withoutGps = alerts.length - points.length;
  const hasGeo = points.length > 0;

  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);
  const tRef = useRef(t);
  tRef.current = t;

  const signature = points.map((alert) => `${alert.sosKey}:${alert.lat},${alert.lng}`).join('|');
  const fittedSignature = useRef(null);

  useEffect(() => {
    const el = mapEl.current;
    if (!el || !hasGeo) return undefined;

    const map = L.map(el, { zoomControl: true, attributionControl: true });
    const satellite = L.tileLayer(SATELLITE, { attribution: ESRI_ATTRIBUTION, maxZoom: 19 });
    const satelliteLabels = L.tileLayer(SATELLITE_LABELS, { attribution: OSM_ATTRIBUTION, maxZoom: 19 });
    const streets = L.tileLayer(STREETS, { attribution: OSM_ATTRIBUTION, maxZoom: 19 });
    const satelliteGroup = L.layerGroup([satellite, satelliteLabels]);

    satelliteGroup.addTo(map);

    const tt = tRef.current;
    L.control
      .layers(
        {
          [tt('dashboard.layerSatellite')]: satelliteGroup,
          [tt('dashboard.layerStreets')]: streets,
        },
        null,
        { position: 'topright', collapsed: true },
      )
      .addTo(map);

    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    fittedSignature.current = null;
    requestAnimationFrame(() => map.invalidateSize());

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, [hasGeo]);

  useEffect(() => {
    const map = mapRef.current;
    const group = markersRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    for (const alert of points) {
      const triage = triageMeta(alert.triage, t);
      const selected = alert.sosKey === selectedId;
      const icon = L.divIcon({
        className: '',
        html: pinHtml(triage.tone, alert.triage === 'critical', selected),
        iconSize: [24, 32],
        iconAnchor: [12, 30],
      });
      const marker = L.marker([alert.lat, alert.lng], { icon, keyboard: true });
      marker.bindTooltip(
        `${triage.label} · ${alert.victimId} · ${formatCoords(alert.lat, alert.lng, t)}`,
        { direction: 'top', offset: [0, -30] },
      );
      marker.on('click', () => onSelect(alert.sosKey));
      group.addLayer(marker);
      bounds.push([alert.lat, alert.lng]);
    }

    if (signature !== fittedSignature.current) {
      fittedSignature.current = signature;
      if (bounds.length === 1) {
        map.setView(bounds[0], 16, { animate: false });
      } else if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate: false });
      }
    }
    map.invalidateSize();
  }, [signature, selectedId, points, t, onSelect]);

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
        {!hasGeo ? (
          <div className="map-empty">
            <span className="map-empty-ring" aria-hidden="true" />
            <p>{t('dashboard.noGeoAlerts')}</p>
            <p className="muted">{t('dashboard.noGeoBody')}</p>
          </div>
        ) : (
          <div
            ref={mapEl}
            className="leaflet-map"
            role="application"
            aria-label={t('dashboard.mapAriaCount', { count: points.length })}
          />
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
