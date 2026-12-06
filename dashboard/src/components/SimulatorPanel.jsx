import { useState } from 'react';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

const PRESETS = [
  { labelKey: 'presetSmall', victims: 6, relays: 2, connectivityDelayMs: 700 },
  { labelKey: 'presetApartment', victims: 12, relays: 3, connectivityDelayMs: 1200 },
  { labelKey: 'presetCity', victims: 24, relays: 4, connectivityDelayMs: 2200 },
];

export default function SimulatorPanel({ onRun, running, error, lastSummary }) {
  const { t } = useI18n();
  const [victims, setVictims] = useState(12);
  const [relays, setRelays] = useState(3);
  const [delay, setDelay] = useState(1200);

  function submit(event) {
    event.preventDefault();
    onRun({
      victimCount: victims,
      relayCount: relays,
      durationMs: Math.max(1200, victims * 220),
      connectivityDelayMs: delay,
    });
  }

  return (
    <section className="sim-panel panel" aria-label={t('dashboard.simulatorAria')}>
      <div className="panel-heading">
        <span className="section-mark" title={t('dashboard.drill')}>
          <Icon name="play" size={18} />
        </span>
        <span className="sr-only">{t('dashboard.drill')}</span>
        <span className="panel-meta mono">demo</span>
      </div>

      <p className="sim-copy">{t('dashboard.simCopy')}</p>

      <div className="preset-row">
        {PRESETS.map((preset) => (
          <button
            key={preset.labelKey}
            type="button"
            className="preset-button"
            onClick={() => {
              setVictims(preset.victims);
              setRelays(preset.relays);
              setDelay(preset.connectivityDelayMs);
            }}
            disabled={running}
          >
            {t(`dashboard.${preset.labelKey}`)}
          </button>
        ))}
      </div>

      <form onSubmit={submit}>
        <label className="range-field">
          <span>
            {t('dashboard.victims')} <b className="mono">{victims}</b>
          </span>
          <input
            type="range"
            min="3"
            max="30"
            step="1"
            value={victims}
            onChange={(event) => setVictims(Number(event.target.value))}
            disabled={running}
          />
        </label>

        <label className="range-field">
          <span>
            {t('dashboard.bleRelays')} <b className="mono">{relays}</b>
          </span>
          <input
            type="range"
            min="1"
            max="6"
            step="1"
            value={relays}
            onChange={(event) => setRelays(Number(event.target.value))}
            disabled={running}
          />
        </label>

        <label className="range-field">
          <span>
            {t('dashboard.offlineWindow')} <b className="mono">{(delay / 1000).toFixed(1)}s</b>
          </span>
          <input
            type="range"
            min="0"
            max="3000"
            step="100"
            value={delay}
            onChange={(event) => setDelay(Number(event.target.value))}
            disabled={running}
          />
        </label>

        <button type="submit" className="primary-button simulate-button" disabled={running}>
          <Icon name={running ? 'radio' : 'play'} size={15} />
          {running ? t('dashboard.broadcasting') : t('dashboard.simulate')}
        </button>
      </form>

      {error && <p className="sim-error" role="alert">{error}</p>}

      {lastSummary && !running && (
        <div className="sim-summary mono">
          <span>{t('dashboard.sumVictims', { count: lastSummary.victims })}</span>
          <span>{t('dashboard.sumForwarded', { count: lastSummary.packetsForwarded })}</span>
          <span>{t('dashboard.sumAlerts', { count: lastSummary.alertsCreated })}</span>
          <span>{t('dashboard.sumDup', { count: lastSummary.duplicates })}</span>
          <span>{t('dashboard.sumRejected', { count: lastSummary.failed })}</span>
        </div>
      )}
    </section>
  );
}
