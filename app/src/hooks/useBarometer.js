import { useEffect, useState } from 'react';

/**
 * Optional barometric altitude. The Generic Sensor API is only available on a
 * handful of browsers (mostly Chromium behind a flag), so this hook fails
 * silently and lets the caller fall back to the GPS altitude.
 *
 * `PressureSensor` reports kilopascals while the older `AmbientPressureSensor`
 * reports hectopascals; both are normalised to hPa here.
 */
export function useBarometer() {
  const [pressureHpa, setPressureHpa] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const Ctor = window.PressureSensor ?? window.AmbientPressureSensor;
    if (typeof Ctor !== 'function') return undefined;

    let sensor;
    try {
      sensor = new Ctor({ frequency: 1 });
      sensor.addEventListener('error', () => {});
      sensor.addEventListener('reading', () => {
        const raw = sensor.pressure;
        if (!Number.isFinite(raw) || raw <= 0) return;
        const hpa = raw < 200 ? raw * 10 : raw;
        setPressureHpa(Number(hpa.toFixed(1)));
      });
      sensor.start();
    } catch {
      return undefined;
    }

    return () => {
      try {
        sensor.stop();
      } catch {
        // Sensor already stopped.
      }
    };
  }, []);

  return pressureHpa;
}
