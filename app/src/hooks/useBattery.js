import { useEffect, useState } from 'react';

/** Battery Status API where available; null means "use the manual value". */
export function useBattery() {
  const [pct, setPct] = useState(null);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
    let mounted = true;
    let battery = null;
    let update = () => {};

    navigator
      .getBattery()
      .then((manager) => {
        if (!mounted) return;
        battery = manager;
        update = () => setPct(Math.round(manager.level * 100));
        setSupported(true);
        update();
        manager.addEventListener('levelchange', update);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      battery?.removeEventListener?.('levelchange', update);
    };
  }, []);

  return { pct, supported };
}
