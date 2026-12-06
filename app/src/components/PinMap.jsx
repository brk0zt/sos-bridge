import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useI18n } from '../i18n.jsx';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const CARTO = 'https://{s}.basemaps.cartocdn.com';
const SATELLITE = `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`;
const SATELLITE_LABELS = `${CARTO}/light_only_labels/{z}/{x}/{y}{r}.png`;
const STREETS = `${CARTO}/rastertiles/voyager/{z}/{x}/{y}{r}.png`;

const ESRI_ATTRIBUTION = 'Esri, Maxar, Earthstar Geographics, and the GIS User Community';
const OSM_ATTRIBUTION = '© OpenStreetMap contributors © CARTO';

export const DEFAULT_CENTER = [39.0, 35.0]; // TÃ¼rkiye

function pinHtml(tone, picked) {
  const cls = picked ? 'is-picked' : '';
  return `<svg class="app-pin pin-${tone} ${cls}" viewBox="0 0 24 32" aria-hidden="true"><path class="pin-body" d="M12 1.6C6.3 1.6 1.6 6.3 1.6 12c0 7.1 10.4 18.4 10.4 18.4S22.4 19.1 22.4 12C22.4 6.3 17.7 1.6 12 1.6z"/><circle class="pin-hole" cx="12" cy="12" r="3.6"/></svg>`;
}

/**
 * Small Leaflet map shared by the victim location picker and the relay's
 * victim-position view. `points` are read-only markers; when `onPick` is
 * provided, tapping the map reports the coordinate back to the parent.
 */
export default function PinMap({
  points = [],
  picked = null,
  onPick,
  center = DEFAULT_CENTER,
  zoom = 6,
  height = 180,
  className = '',
}) {
  const { t } = useI18n();
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const pointsKey = points.map((p) => `${p.key}:${p.lat},${p.lng}`).join('|');
  const fittedKey = useRef(null);

  useEffect(() => {
    const el = mapEl.current;
    if (!el) return undefined;

    const map = L.map(el, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
    const satellite = L.tileLayer(SATELLITE, { attribution: ESRI_ATTRIBUTION, maxZoom: 19 });
    const satelliteLabels = L.tileLayer(SATELLITE_LABELS, { attribution: OSM_ATTRIBUTION, maxZoom: 19 });
    const streets = L.tileLayer(STREETS, { attribution: OSM_ATTRIBUTION, maxZoom: 19 });
    const satelliteGroup = L.layerGroup([satellite, satelliteLabels]);
    satelliteGroup.addTo(map);
    streets.addTo(map);
    streets.remove();

    const tt = t;
    L.control
      .layers(
        {
          [tt('map.layerSatellite')]: satelliteGroup,
          [tt('map.layerStreets')]: streets,
        },
        null,
        { position: 'topright', collapsed: true },
      )
      .addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    fittedKey.current = null;

    if (onPickRef.current) {
      map.on('click', (event) => onPickRef.current([event.latlng.lat, event.latlng.lng]));
    }

    const [clat, clng] = center;
    if (points.length === 0) map.setView([clat, clng], zoom, { animate: false });
    requestAnimationFrame(() => map.invalidateSize());

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const allPoints = useMemo(() => {
    const list = points.map((p) => ({ ...p, picked: false }));
    if (picked && Number.isFinite(picked[0]) && Number.isFinite(picked[1])) {
      list.push({ key: '__picked', lat: picked[0], lng: picked[1], tone: 'accent', picked: true });
    }
    return list;
  }, [pointsKey, picked?.[0], picked?.[1]]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = [];
    for (const point of allPoints) {
      const icon = L.divIcon({
        className: '',
        html: pinHtml(point.tone ?? 'pin', point.picked),
        iconSize: [24, 32],
        iconAnchor: [12, 30],
      });
      const marker = L.marker([point.lat, point.lng], { icon, keyboard: true });
      if (point.title) marker.bindTooltip(point.title, { direction: 'top', offset: [0, -30] });
      layer.addLayer(marker);
      bounds.push([point.lat, point.lng]);
    }

    const fitKey = `${pointsKey}|${picked ? picked.join(',') : ''}`;
    if (fitKey !== fittedKey.current && bounds.length > 0 && !onPick) {
      fittedKey.current = fitKey;
      if (bounds.length === 1) map.setView(bounds[0], 16, { animate: false });
      else map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16, animate: false });
    } else if (bounds.length === 0 && !onPick) {
      fittedKey.current = fitKey;
      const [clat, clng] = center;
      map.setView([clat, clng], zoom, { animate: false });
    }
    map.invalidateSize();
  }, [pointsKey, picked?.[0], picked?.[1], allPoints]);

  return (
    <div
      ref={mapEl}
      className={`pin-map ${className}`}
      style={{ height: `${height}px` }}
      role="application"
      aria-label={t('map.pickerAria')}
    />
  );
}
