import { useCallback, useEffect, useState } from 'react';
import { readJson, writeJson } from '../lib/storage.js';

const FIX_KEY = 'sos.lastFix';

/**
 * High-accuracy GPS fix with a cached last-known position.
 *
 * The app asks for a fix as soon as it mounts — a victim should not have to
 * discover a button before their position is attached to an SOS. A cached fix
 * is still valuable in a collapsed building where a new lock may never happen.
 */
export function useGeolocation() {
  const [fix, setFixState] = useState(() => readJson(FIX_KEY, null));
  const [status, setStatus] = useState(() => (readJson(FIX_KEY, null) ? 'cached' : 'idle'));

  const setFix = useCallback((next) => {
    setFixState(next);
    if (next) writeJson(FIX_KEY, next);
  }, []);

  const request = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFix({
          lat: Number(position.coords.latitude.toFixed(7)),
          lng: Number(position.coords.longitude.toFixed(7)),
          accuracy: Math.round(position.coords.accuracy ?? 0),
          altitude:
            position.coords.altitude === null ? null : Math.round(position.coords.altitude),
          capturedAt: new Date().toISOString(),
          source: 'gps',
        });
        setStatus('ok');
      },
      (error) => {
        setStatus(error.code === 1 ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  }, [setFix]);

  // Automatic first attempt. Browsers that remember a previous "denied" answer
  // would reject instantly, so skip the wasted prompt in that case.
  useEffect(() => {
    let cancelled = false;
    async function autoLocate() {
      try {
        const permission = await navigator.permissions?.query({ name: 'geolocation' });
        if (cancelled) return;
        if (permission?.state === 'denied') {
          setStatus('denied');
          return;
        }
      } catch {
        // Permissions API unavailable — fall through to the plain request.
      }
      if (!cancelled) request();
    }
    autoLocate();
    return () => {
      cancelled = true;
    };
  }, [request]);

  const setManual = useCallback(
    (lat, lng, extra = {}) => {
      setFix({
        lat,
        lng,
        accuracy: null,
        altitude: null,
        capturedAt: new Date().toISOString(),
        source: 'manual',
        ...extra,
      });
      setStatus('manual');
    },
    [setFix],
  );

  return { fix, status, request, setManual };
}
