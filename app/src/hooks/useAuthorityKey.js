import { useEffect, useState } from 'react';
import { fetchAuthorityKey } from '../lib/api.js';
import { readJson, writeJson } from '../lib/storage.js';

const ENV_PUBLIC_KEY = import.meta.env.VITE_AUTHORITY_PUBLIC_KEY ?? null;
const CACHE_KEY = 'sos.authorityKey';
const DEFAULT_ALGORITHM = 'X25519 + HKDF-SHA256 + AES-256-GCM';

function cachedAuthority() {
  const cached = readJson(CACHE_KEY, null);
  if (!cached || typeof cached.publicKey !== 'string') return null;
  return cached;
}

/**
 * Resolve the authority X25519 public key.
 *
 * The key is not secret, and a victim may need to send an SOS long after the
 * network died. We therefore cache the last successful response in
 * localStorage and keep working offline. A cached key is only used when the
 * live request fails; a successful response always wins so key rotation is
 * picked up as soon as the authority is reachable again.
 */
export function useAuthorityKey() {
  const [state, setState] = useState(() => {
    const cached = cachedAuthority();
    const publicKey = ENV_PUBLIC_KEY ?? cached?.publicKey ?? null;
    return {
      status: publicKey ? 'ready' : 'loading',
      publicKey,
      keyId: ENV_PUBLIC_KEY ? 'env' : (cached?.keyId ?? null),
      groundAltitudeM: cached?.groundAltitudeM ?? 640,
      algorithm: cached?.algorithm ?? DEFAULT_ALGORITHM,
      source: ENV_PUBLIC_KEY ? 'env' : cached ? 'cache' : null,
      cachedAt: cached?.fetchedAt ?? null,
      error: null,
      degraded: false,
    };
  });

  useEffect(() => {
    let cancelled = false;
    fetchAuthorityKey()
      .then((info) => {
        if (cancelled) return;
        const record = {
          publicKey: info.publicKey,
          keyId: info.keyId,
          groundAltitudeM: info.groundAltitudeM ?? 640,
          algorithm: info.algorithm ?? DEFAULT_ALGORITHM,
          fetchedAt: new Date().toISOString(),
        };
        writeJson(CACHE_KEY, record);
        setState({
          status: 'ready',
          publicKey: record.publicKey,
          keyId: record.keyId,
          groundAltitudeM: record.groundAltitudeM,
          algorithm: record.algorithm,
          source: 'live',
          cachedAt: record.fetchedAt,
          error: null,
          degraded: false,
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setState((previous) => {
          if (previous.publicKey) {
            return {
              ...previous,
              status: 'ready',
              degraded: true,
              error: error.message,
            };
          }
          return { ...previous, status: 'error', error: error.message };
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
