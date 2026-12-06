/**
 * Geo and signal helpers shared by the simulator, backend and dashboard.
 */
import { DEFAULTS } from './constants.js';

const EARTH_RADIUS_M = 6_371_000;

/**
 * Log-distance path-loss model. RSSI is noisy and easily spoofed, so the
 * dashboard only ever presents a coarse proximity band.
 *
 * @param {number} rssi dBm
 * @param {{ txPowerDbm?: number, pathLossExponent?: number }} [options]
 * @returns {number} Estimated distance in metres.
 */
export function rssiToMeters(rssi, options = {}) {
  if (typeof rssi !== 'number' || !Number.isFinite(rssi)) return Number.NaN;
  const txPower = options.txPowerDbm ?? DEFAULTS.bleTxPowerDbm;
  const exponent = options.pathLossExponent ?? DEFAULTS.blePathLossExponent;
  const metres = 10 ** ((txPower - rssi) / (10 * exponent));
  return Math.min(2000, Math.max(0.2, Number(metres.toFixed(2))));
}

/**
 * @typedef {'immediate'|'near'|'mid'|'far'|'unknown'} ProximityBandKey
 * @typedef {{ key: ProximityBandKey, label: string, labelTr: string, maxMeters: number|null }} ProximityBand
 */

/** @type {ProximityBand[]} */
export const PROXIMITY_BANDS = [
  { key: 'immediate', label: 'Under 5 m', labelTr: '5 m altı', maxMeters: 5 },
  { key: 'near', label: '5–20 m', labelTr: '5–20 m', maxMeters: 20 },
  { key: 'mid', label: '20–50 m', labelTr: '20–50 m', maxMeters: 50 },
  { key: 'far', label: 'Over 50 m', labelTr: '50 m üzeri', maxMeters: null },
];

/**
 * @param {number|null|undefined} metres
 * @returns {ProximityBand}
 */
export function proximityBand(metres) {
  if (typeof metres !== 'number' || !Number.isFinite(metres)) {
    return { key: 'unknown', label: 'Unknown', labelTr: 'Bilinmiyor', maxMeters: null };
  }
  return PROXIMITY_BANDS.find((band) => band.maxMeters === null || metres < band.maxMeters);
}

/**
 * Convert a barometric pressure reading to altitude using the ISA barometric
 * formula. Phone barometers are accurate to roughly ±1 m, good enough for a
 * floor estimate in a collapsed building.
 *
 * @param {number} pressureHpa
 * @param {number} [seaLevelPressureHpa]
 * @returns {number} Altitude in metres.
 */
export function pressureToAltitudeM(pressureHpa, seaLevelPressureHpa = DEFAULTS.seaLevelPressureHpa) {
  if (
    typeof pressureHpa !== 'number' ||
    !Number.isFinite(pressureHpa) ||
    pressureHpa < 300 ||
    pressureHpa > 1100
  ) {
    throw new RangeError('Pressure must be between 300 and 1100 hPa');
  }
  return 44330 * (1 - (pressureHpa / seaLevelPressureHpa) ** (1 / 5.255));
}

/**
 * Estimate a floor from an absolute altitude and a local ground reference.
 * Floor 0 is ground level; negative values are basements.
 *
 * @param {number|null} altitudeM
 * @param {number} groundAltitudeM
 * @param {number} [floorHeightM]
 * @returns {number|null}
 */
export function estimateFloor(
  altitudeM,
  groundAltitudeM = DEFAULTS.groundAltitudeM,
  floorHeightM = DEFAULTS.floorHeightM,
) {
  if (typeof altitudeM !== 'number' || !Number.isFinite(altitudeM)) return null;
  if (!Number.isFinite(groundAltitudeM) || floorHeightM <= 0) return null;
  return Math.round((altitudeM - groundAltitudeM) / floorHeightM);
}

/**
 * Great-circle distance in metres.
 * @param {{ lat: number, lng: number }} a
 * @param {{ lat: number, lng: number }} b
 * @returns {number}
 */
export function haversineMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** @param {number} metres */
export function formatDistance(metres) {
  if (!Number.isFinite(metres)) return '—';
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/** @param {number} floor */
export function formatFloor(floor) {
  if (floor === null || floor === undefined) return 'Unknown';
  if (floor === 0) return 'Ground floor';
  if (floor < 0) return `Basement ${Math.abs(floor)}`;
  return `Floor ${floor}`;
}
