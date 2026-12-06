import { useEffect, useRef, useState } from 'react';
import { buildTileGrid } from '../lib/tiles.js';
import { useI18n } from '../i18n.jsx';

const ZOOM = 15;
const HEIGHT = 148;

/**
 * Static OpenStreetMap preview around one coordinate.
 *
 * Only the tiles the 148 px viewport needs are requested (no prefetch), and the
 * attribution link is always visible — both required by the OSM tile policy.
 * Offline the dark grid stays behind the images, so the card never collapses.
 */
export default function MiniMap({ lat, lng, label }) {
  const { t } = useI18n();
  const frameRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(0);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return undefined;
    const measure = () => setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    setLoaded(0);
    setFailed(0);
  }, [lat, lng]);

  const grid = buildTileGrid(lat, lng, ZOOM, width, HEIGHT);
  const total = grid.tiles.length;
  const offline = total > 0 && failed >= total && loaded === 0;

  return (
    <div
      ref={frameRef}
      className={`mini-map ${offline ? 'is-offline' : ''}`}
      style={{ height: `${HEIGHT}px` }}
      role="group"
      aria-label={label ?? t('map.aria')}
    >
      <div className="mini-map-grid" aria-hidden="true" />

      <div className="mini-map-layer" aria-hidden="true">
        {grid.tiles.map((tile) => (
          <img
            key={tile.key}
            className="mini-map-tile"
            src={tile.url}
            alt=""
            width={256}
            height={256}
            style={{ left: `${tile.left}px`, top: `${tile.top}px` }}
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded((count) => count + 1)}
            onError={() => setFailed((count) => count + 1)}
          />
        ))}
      </div>

      <span className="mini-map-pin" aria-hidden="true">
        <span className="mini-map-pin-ring" />
        <span className="mini-map-pin-dot" />
      </span>

      {offline && <p className="mini-map-offline">{t('map.offline')}</p>}

      <span className="mini-map-attribution">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © {t('map.attribution')}
        </a>
      </span>
    </div>
  );
}
