/**
 * Express application factory. Kept free of process concerns so tests can spin
 * up an isolated app with temp storage and an ephemeral port.
 */
import cors from 'cors';
import express from 'express';
import { PROTOCOL_VERSION, SIZES } from '@sos-bridge/protocol';
import { runScenario } from '@sos-bridge/simulator';
import { ApiError } from './errors.js';
import { createAlertsRouter } from './routes/alerts.js';
import { createSatelliteRouter } from './routes/satellite.js';
import { createSimulateRouter } from './routes/simulate.js';

/**
 * @param {object} deps
 * @param {ReturnType<import('./config.js').loadConfig>} deps.config
 * @param {{ publicKey: Uint8Array, publicKeyBase64Url: string, keyId: string, createdAt: string }} deps.authority
 * @param {import('./store.js').AlertStore} deps.store
 * @param {import('./events.js').EventHub} deps.events
 * @param {{ ingestBatch: (body: unknown) => Promise<object> }} deps.ingest
 * @param {Function} [deps.scenarioRunner]
 */
export function createApp({
  config,
  authority,
  store,
  events,
  ingest,
  scenarioRunner = runScenario,
}) {
  const app = express();
  const simulationState = { running: false, lastSummary: null };

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
    }),
  );
  app.use(express.json({ limit: '512kb' }));

  // Domain events → SSE.
  store.on('alert.created', (alert) => events.broadcast('alert.created', alert));
  store.on('alert.updated', (alert) => events.broadcast('alert.updated', alert));
  store.on('relay.seen', (relay) => events.broadcast('relay.seen', relay));
  store.on('ingest.failure', (failure) => events.broadcast('ingest.failure', failure));
  store.on('store.reset', (data) => events.broadcast('store.reset', data));

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'sos-bridge-backend',
      uptimeSeconds: Math.round(process.uptime()),
      now: new Date().toISOString(),
    });
  });

  app.get('/api', (_req, res) => {
    res.json({
      name: 'SOS Bridge — Disaster Triage & Satellite Bridge',
      protocolVersion: PROTOCOL_VERSION,
      endpoints: [
        'GET /health',
        'GET /api/authority/public-key',
        'POST /api/satellite/ingest',
        'GET /api/alerts',
        'GET /api/stats',
        'GET /api/events',
        'POST /api/simulate',
        'POST /api/admin/reset',
      ],
    });
  });

  app.get('/api/authority/public-key', (_req, res) => {
    res.json({
      algorithm: 'X25519 + HKDF-SHA256 + AES-256-GCM',
      curve: 'X25519',
      cipher: 'AES-256-GCM',
      publicKey: authority.publicKeyBase64Url,
      keyId: authority.keyId,
      createdAt: authority.createdAt,
      protocolVersion: PROTOCOL_VERSION,
      sizes: SIZES,
      groundAltitudeM: config.groundAltitudeM,
    });
  });

  app.use('/api/satellite', createSatelliteRouter({ config, ingest }));
  app.use(
    '/api',
    createAlertsRouter({
      store,
      events,
      config,
      getSimulationState: () => simulationState,
    }),
  );
  app.use(
    '/api',
    createSimulateRouter({
      config,
      authority,
      ingest,
      events,
      scenarioRunner,
      state: simulationState,
    }),
  );

  app.post('/api/admin/reset', async (req, res, next) => {
    if (!config.allowSimulate) {
      return next(new ApiError(403, 'RESET_DISABLED', 'Reset is disabled in production mode'));
    }
    try {
      await store.reset();
      res.json({ ok: true, resetAt: new Date().toISOString() });
    } catch (error) {
      next(error);
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Unknown endpoint' } });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    if (res.headersSent) return;
    const isParseError = error?.type === 'entity.parse.failed';
    const status = isParseError ? 400 : (error?.status ?? 500);
    const code = isParseError
      ? 'INVALID_JSON'
      : (error?.code ?? 'INTERNAL_ERROR');
    if (status >= 500) {
      console.error('[api] unhandled error:', error);
    }
    res.status(status).json({
      error: {
        code,
        message:
          status >= 500 && !config.isDemo
            ? 'Internal server error'
            : (error?.message ?? 'Internal server error'),
        ...(error?.details ? { details: error.details } : {}),
      },
    });
  });

  return app;
}
