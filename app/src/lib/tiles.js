/**
 * Minimal Web Mercator tile math for the OpenStreetMap raster layer.
 *
 * Kept dependency-free on purpose: the victim app ships a single small bundle
 * and only needs a static preview around one coordinate, so pulling in a full
 * map library (Leaflet/MapLibre) would be more code than the feature itself.
 *
 * Tile URL policy: https://operations.osmfoundation.org/policies/tiles/
 * — visible attribution is rendered by `MiniMap`, tiles are never prefetched
 *   or stored by the service worker (cross-origin requests are ignored there).
 */

export const TILE_SIZE = 256;

/** Web Mercator cuts the poles off at ±85.05112878°. */
export const MAX_MERCATOR_LAT = 85.05112878;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Project a coordinate to world pixels at a zoom level.
 * @returns {{ x: number, y: number }}
 */
export function project(lat, lng, zoom = 0) {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLat = clamp(Number(lat), -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT);
  const sin = Math.sin((safeLat * Math.PI) / 180);
  return {
    x: ((Number(lng) + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

/**
 * Build the tiles needed to cover a `width` × `height` viewport centred on a
 * coordinate. Offsets are relative to the viewport centre, so the caller can
 * place every tile inside a zero-sized, centred layer.
 *
 * @param {number} lat
 * @param {number} lng
 * @param {number} zoom
 * @param {number} width  visible width in CSS pixels
 * @param {number} height visible height in CSS pixels
 * @returns {{ tiles: Array<{ key: string, x: number, y: number, zoom: number, left: number, top: number, url: string }>, center: { x: number, y: number } | null, zoom: number }}
 */
export function buildTileGrid(lat, lng, zoom, width, height) {
  if (![lat, lng, zoom, width, height].every((value) => Number.isFinite(Number(value)))) {
    return { tiles: [], center: null, zoom: 0 };
  }
  if (width <= 0 || height <= 0) return { tiles: [], center: null, zoom: 0 };

  const z = clamp(Math.round(zoom), 0, 19);
  const center = project(lat, lng, z);
  const count = 2 ** z;
  const tiles = [];

  const firstX = Math.floor((center.x - width / 2) / TILE_SIZE);
  const lastX = Math.floor((center.x + width / 2) / TILE_SIZE);
  const firstY = Math.floor((center.y - height / 2) / TILE_SIZE);
  const lastY = Math.floor((center.y + height / 2) / TILE_SIZE);

  for (let y = firstY; y <= lastY; y += 1) {
    // Rows outside the world are simply absent (poles).
    if (y < 0 || y >= count) continue;
    for (let x = firstX; x <= lastX; x += 1) {
      // Columns wrap across the antimeridian.
      const wrappedX = ((x % count) + count) % count;
      tiles.push({
        key: `${x}:${y}`,
        x: wrappedX,
        y,
        zoom: z,
        left: x * TILE_SIZE - center.x,
        top: y * TILE_SIZE - center.y,
        url: `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`,
      });
    }
  }

  return { tiles, center, zoom: z };
}
