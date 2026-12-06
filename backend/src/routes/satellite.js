import { Router } from 'express';
import { requireSatelliteToken } from '../middleware/auth.js';

/**
 * Simulated satellite / Direct-to-Cell gateway endpoints.
 * @param {{ config: object, ingest: { ingestBatch: (body: unknown) => Promise<object> } }} deps
 */
export function createSatelliteRouter({ config, ingest }) {
  const router = Router();

  router.post(
    '/ingest',
    requireSatelliteToken(config.satelliteToken),
    async (req, res, next) => {
      try {
        const result = await ingest.ingestBatch(req.body);
        res.status(202).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
