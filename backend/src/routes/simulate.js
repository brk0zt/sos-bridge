import { Router } from 'express';
import { ApiError } from '../errors.js';

/** @param {unknown} value @param {string} name @param {number} min @param {number} max @param {number} fallback */
function integer(value, name, min, max, fallback) {
  if (value === undefined || value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new ApiError(400, 'INVALID_SIMULATION', `${name} must be an integer ${min}-${max}`);
  }
  return parsed;
}

/**
 * Demo-only endpoint that runs the mock earthquake through the real BLE
 * chunking, sealing, relay and ingest path.
 * @param {object} deps
 * @param {ReturnType<import('../config.js').loadConfig>} deps.config
 * @param {{ publicKey: Uint8Array }} deps.authority
 * @param {{ ingestBatch: (body: unknown) => Promise<object> }} deps.ingest
 * @param {import('../events.js').EventHub} deps.events
 * @param {Function} deps.scenarioRunner
 * @param {{ running: boolean, lastSummary: object|null }} deps.state
 */
export function createSimulateRouter({ config, authority, ingest, events, scenarioRunner, state }) {
  const router = Router();

  router.post('/simulate', async (req, res, next) => {
    if (!config.allowSimulate) {
      return next(new ApiError(403, 'SIMULATION_DISABLED', 'ALLOW_SIMULATE=false'));
    }
    if (state.running) {
      return next(new ApiError(409, 'SIMULATION_RUNNING', 'A simulation is already running'));
    }

    try {
      const victimCount = integer(req.body?.victimCount, 'victimCount', 1, 40, 10);
      const relayCount = integer(req.body?.relayCount, 'relayCount', 1, 6, 3);
      const durationMs = integer(req.body?.durationMs, 'durationMs', 0, 15000, 2200);
      const connectivityDelayMs = integer(
        req.body?.connectivityDelayMs,
        'connectivityDelayMs',
        0,
        15000,
        900,
      );

      state.running = true;
      state.lastSummary = null;

      const summary = await scenarioRunner({
        authorityPublicKey: authority.publicKey,
        victimCount,
        relayCount,
        durationMs,
        connectivityDelayMs,
        center: config.demoCenter,
        groundAltitudeM: config.groundAltitudeM,
        onEvent: (event) => events.broadcast(event.type, event.data ?? {}),
        ingest: (batch) => ingest.ingestBatch(batch),
      });

      state.lastSummary = summary;
      res.json({ ok: true, summary });
    } catch (error) {
      events.broadcast('simulation.failed', {
        message: error instanceof Error ? error.message : 'simulation failed',
      });
      next(error);
    } finally {
      state.running = false;
    }
  });

  return router;
}
