import crypto from 'node:crypto';
import { ApiError } from '../errors.js';

/**
 * Shared-secret authentication for the simulated Direct-to-Cell gateway.
 * In production this would be mutual TLS or a signed gateway identity.
 * @param {string} expectedToken
 */
export function requireSatelliteToken(expectedToken) {
  const expected = Buffer.from(expectedToken, 'utf8');
  return (req, _res, next) => {
    const header = req.get('x-satellite-token') ?? '';
    const bearer = (req.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const provided = Buffer.from(header || bearer, 'utf8');
    const ok =
      provided.length === expected.length &&
      crypto.timingSafeEqual(provided, expected);
    if (!ok) {
      return next(
        new ApiError(401, 'UNAUTHORIZED', 'Missing or invalid x-satellite-token'),
      );
    }
    return next();
  };
}
