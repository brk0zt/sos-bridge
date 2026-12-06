/**
 * Tiny, dependency-free i18n layer shared by the victim/relay app and the
 * authority dashboard.
 *
 * - Dictionaries are nested objects; keys are dot paths (`triage.critical`).
 * - `{name}` placeholders are replaced from the vars object.
 * - Turkish is the default because the product targets Turkish disaster
 *   response; the browser language still wins when it is supported.
 * - Date/time and relative-time formatting use `Intl`, so month names and
 *   "3 dakika önce" come from the platform rather than the dictionary.
 */
import en from './en.js';
import tr from './tr.js';

export const SUPPORTED_LOCALES = Object.freeze(['tr', 'en']);
export const DEFAULT_LOCALE = 'tr';
export const LOCALE_LABELS = Object.freeze({ tr: 'TR', en: 'EN' });

const MESSAGES = Object.freeze({ en, tr });
const INTL_LOCALE = Object.freeze({ tr: 'tr-TR', en: 'en-GB' });

function lookup(dictionary, key) {
  return key
    .split('.')
    .reduce(
      (value, part) => (value && typeof value === 'object' ? value[part] : undefined),
      dictionary,
    );
}

/** True when the locale has a string for this key (used for error-code fallbacks). */
export function hasMessage(locale, key) {
  const dictionary = MESSAGES[locale] ?? MESSAGES[DEFAULT_LOCALE];
  return typeof lookup(dictionary, key) === 'string';
}

/**
 * Translate a dot-path key. Missing keys fall back to English, then to the key
 * itself so a typo is visible instead of silently rendering nothing.
 */
export function translate(locale, key, vars) {
  const dictionary = MESSAGES[locale] ?? MESSAGES[DEFAULT_LOCALE];
  const template = lookup(dictionary, key) ?? lookup(MESSAGES[DEFAULT_LOCALE], key);
  if (typeof template !== 'string') return key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    vars[name] === undefined || vars[name] === null ? match : String(vars[name]),
  );
}

/** Map `tr`, `tr-TR`, `TR` to a supported locale, or null. */
export function normalizeLocale(value) {
  if (!value) return null;
  const lower = String(value).toLowerCase();
  return SUPPORTED_LOCALES.find((locale) => lower === locale || lower.startsWith(`${locale}-`)) ?? null;
}

/**
 * Resolve the startup locale: an explicit stored choice, then the browser
 * language list, then Turkish.
 */
export function detectLocale(stored, languages) {
  const explicit = normalizeLocale(stored);
  if (explicit) return explicit;

  const candidates =
    languages ?? (typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []);
  for (const candidate of candidates) {
    const match = normalizeLocale(candidate);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

export function intlLocale(locale) {
  return INTL_LOCALE[locale] ?? INTL_LOCALE[DEFAULT_LOCALE];
}

/** 24-hour clock in the active locale. */
export function formatClock(value = new Date(), locale = DEFAULT_LOCALE) {
  return new Date(value).toLocaleTimeString(intlLocale(locale), { hour12: false });
}

/** Short date + time with localized month names. */
export function formatDateTime(value, locale = DEFAULT_LOCALE) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(intlLocale(locale), {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/** Localized relative time: "just now", "3m ago", "3 dk önce". */
export function formatRelative(iso, locale = DEFAULT_LOCALE, now = Date.now()) {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '—';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  const formatter = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });

  if (seconds < 10) return formatter.format(0, 'second');
  if (seconds < 60) return formatter.format(-seconds, 'second');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return formatter.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatter.format(-hours, 'hour');
  return formatter.format(-Math.floor(hours / 24), 'day');
}

/** Floor label derived from barometric altitude. */
export function formatFloor(floor, t) {
  if (floor === null || floor === undefined) return t('floor.unknown');
  if (floor === 0) return t('floor.ground');
  if (floor < 0) return t('floor.basement', { n: Math.abs(floor) });
  return t('floor.floor', { n: floor });
}

/** "37.57530, 37.32290" or a localized "no fix" label. */
export function formatCoords(lat, lng, t) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return t('sensor.noFix');
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/** Deep key list, used by tests to assert EN/TR parity. */
export function dictionaryKeys(locale) {
  const dictionary = MESSAGES[locale];
  const keys = [];
  const walk = (node, prefix) => {
    for (const [key, value] of Object.entries(node)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (value && typeof value === 'object') walk(value, path);
      else keys.push(path);
    }
  };
  if (dictionary) walk(dictionary, '');
  return keys.sort();
}
