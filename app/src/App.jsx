import { useEffect, useState } from 'react';
import RelayMode from './modes/RelayMode.jsx';
import VictimMode from './modes/VictimMode.jsx';
import LocaleSwitch from './components/LocaleSwitch.jsx';
import { useAuthorityKey } from './hooks/useAuthorityKey.js';
import { useI18n } from './i18n.jsx';
import { readString, writeString } from './lib/storage.js';

const MODE_KEY = 'sos.mode';
const LOW_POWER_KEY = 'sos.lowPower';
const MODES = ['victim', 'relay'];

/**
 * Deep link for role previews: `/?mode=relay` opens that tab directly on the
 * relay screen. Two tabs can then run victim and relay side by side without
 * fighting over the shared `sos.mode` localStorage entry.
 */
function readInitialMode() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('mode');
    if (MODES.includes(fromUrl)) return fromUrl;
  } catch {
    // A malformed URL just falls back to the stored mode.
  }
  return readString(MODE_KEY, 'victim') === 'relay' ? 'relay' : 'victim';
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export default function App() {
  const [mode, setMode] = useState(readInitialMode);
  const [lowPower, setLowPower] = useState(() => readString(LOW_POWER_KEY) === '1');
  const authority = useAuthorityKey();
  const now = useNow();
  const { t } = useI18n();

  useEffect(() => {
    writeString(MODE_KEY, mode);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', mode);
      window.history.replaceState(null, '', url);
    } catch {
      // Keep the tab usable even if history is unavailable.
    }
  }, [mode]);

  useEffect(() => {
    document.title = t(mode === 'victim' ? 'app.titleVictim' : 'app.titleRelay');
  }, [mode, t]);

  useEffect(() => {
    writeString(LOW_POWER_KEY, lowPower ? '1' : '0');
    document.documentElement.dataset.lowPower = lowPower ? 'on' : 'off';
  }, [lowPower]);

  return (
    <div className={`app ${lowPower ? 'is-low-power' : ''}`}>
      <nav className="mode-switch" aria-label={t('app.modeNav')}>
        <div className="mode-switch-brand">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-name">SOS Bridge</span>
        </div>

        <div className="mode-tabs" role="tablist" aria-label={t('app.roleNav')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'victim'}
            className={mode === 'victim' ? 'is-active' : ''}
            onClick={() => setMode('victim')}
          >
            {t('app.victim')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'relay'}
            className={mode === 'relay' ? 'is-active' : ''}
            onClick={() => setMode('relay')}
          >
            {t('app.relay')}
          </button>
        </div>

        <div className="nav-actions">
          <LocaleSwitch />
          <button
            type="button"
            role="switch"
            aria-checked={lowPower}
            className={`low-power-switch ${lowPower ? 'is-on' : ''}`}
            onClick={() => setLowPower((value) => !value)}
            title={t('app.lowPowerHint')}
          >
            <span className="switch-track" aria-hidden="true">
              <span />
            </span>
            {t('app.lowPower')}
          </button>
        </div>
      </nav>

      {mode === 'victim' ? (
        <VictimMode authority={authority} lowPower={lowPower} />
      ) : (
        <RelayMode now={now} />
      )}

      <footer className="app-foot">
        <span>{t('app.footer')}</span>
        <span className="mono">
          {authority.status === 'ready'
            ? `${authority.keyId} · ${authority.algorithm}`
            : t('app.keyUnavailable')}
        </span>
      </footer>
    </div>
  );
}
