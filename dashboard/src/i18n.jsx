import { useContext, useEffect, useMemo, useState } from 'react';
import { detectLocale, normalizeLocale, translate } from '@sos-bridge/i18n';
import { LocaleContext } from './locale-context.js';

const STORAGE_KEY = 'sos.dashboard.locale';

function readStoredLocale() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLocale(locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Private mode: the in-memory locale still works for this session.
  }
}

/** Locale provider for the authority dashboard. */
export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(() => detectLocale(readStoredLocale()));

  const value = useMemo(
    () => ({
      locale,
      setLocale(next) {
        const normalized = normalizeLocale(next);
        if (!normalized) return;
        writeStoredLocale(normalized);
        setLocaleState(normalized);
      },
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translate(locale, 'dashboard.title');
  }, [locale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error('useI18n must be used inside LocaleProvider');
  return context;
}
