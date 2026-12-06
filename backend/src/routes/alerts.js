import { Router } from 'express';

/**
 * Read-only authority endpoints consumed by the dashboard.
 * @param {{ store: import('../store.js').AlertStore, events: import('../events.js').EventHub,
 *   config: object, getSimulationState: () => object }} deps
 */
export function createAlertsRouter({ store, events, config, getSimulationState }) {
  const router = Router();

  router.get('/alerts', (req, res) => {
    const alerts = store.listAlerts({
      triage: req.query.triage,
      bloodType: req.query.bloodType,
      condition: req.query.condition,
      search: req.query.search,
      limit: Number(req.query.limit) || 500,
    });
    res.json({
      alerts,
      total: alerts.length,
      groundAltitudeM: config.groundAltitudeM,
      serverTime: new Date().toISOString(),
    });
  });

  router.get('/stats', (_req, res) => {
    res.json({
      ...store.stats(),
      groundAltitudeM: config.groundAltitudeM,
      demoCenter: config.demoCenter,
      simulation: getSimulationState(),
    });
  });

  router.get('/events', (req, res) => {
    events.attach(req, res);
  });

  return router;
}
