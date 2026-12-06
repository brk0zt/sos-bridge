import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string|undefined} value @param {number} fallback */
function toNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Load runtime configuration from environment variables with safe demo
 * defaults. Paths are absolute so the server behaves the same from any cwd.
 * @param {NodeJS.ProcessEnv} [env]
 */
export function loadConfig(env = process.env) {
  const dataDir = env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(backendRoot, 'data');

  return Object.freeze({
    backendRoot,
    dataDir,
    keyFile: env.AUTHORITY_KEY_FILE
      ? path.resolve(env.AUTHORITY_KEY_FILE)
      : path.join(dataDir, 'authority-keys.json'),
    alertFile: env.ALERT_FILE
      ? path.resolve(env.ALERT_FILE)
      : path.join(dataDir, 'alerts.jsonl'),
    port: toNumber(env.PORT, 4000),
    satelliteToken: env.SATELLITE_TOKEN ?? 'dev-satellite-token',
    groundAltitudeM: toNumber(env.GROUND_ALTITUDE_M, 640),
    allowSimulate: env.ALLOW_SIMULATE !== 'false',
    corsOrigin: env.CORS_ORIGIN ?? '*',
    maxBatchPackets: toNumber(env.MAX_BATCH_PACKETS, 200),
    demoCenter: {
      lat: toNumber(env.DEMO_LAT, 37.5753),
      lng: toNumber(env.DEMO_LNG, 37.3229),
    },
    isDemo: env.NODE_ENV !== 'production',
  });
}
