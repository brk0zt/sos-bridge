import { useEffect } from 'react';

/**
 * Keep the screen awake while the victim is waiting under rubble. Best effort:
 * Wake Lock is only available on HTTPS/localhost and is released by the OS on
 * backgrounding.
 */
export function useWakeLock(enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return undefined;

    let lock = null;
    let cancelled = false;

    async function request() {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        // Battery saver or an unsupported context can refuse; ignore.
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'visible' && !cancelled) request();
    }

    request();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      lock?.release?.().catch(() => {});
    };
  }, [enabled]);
}
