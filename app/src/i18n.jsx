import { useContext, useEffect, useMemo, useState } from 'react';
import { detectLocale, normalizeLocale, translate } from '@sos-bridge/i18n';
import { LocaleContext } from './locale-context.js';
import { readString, writeString } from './lib/storage.js';

const STORAGE_KEY = 'sos.locale';

/**
 * Locale provider for the victim/relay app. The choice is persisted so a
 * rescuer who switches to Turkish keeps it after a reload — including an
 * offline reload served by the service worker.
 */
export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(() => detectLocale(readString(STORAGE_KEY)));

  const value = useMemo(
    () => ({
      locale,
      setLocale(next) {
        const normalized = normalizeLocale(next);
        if (!normalized) return;
        writeString(STORAGE_KEY, normalized);
        setLocaleState(normalized);
      },
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error('useI18n must be used inside LocaleProvider');
  return context;
}

