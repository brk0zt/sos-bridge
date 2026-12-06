import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCALE,
  dictionaryKeys,
  detectLocale,
  formatClock,
  formatCoords,
  formatFloor,
  formatRelative,
  normalizeLocale,
  translate,
} from '../src/index.js';

test('English and Turkish dictionaries have identical keys', () => {
  assert.deepEqual(dictionaryKeys('tr'), dictionaryKeys('en'));
});

test('translate interpolates placeholders and falls back to the key', () => {
  assert.equal(
    translate('en', 'relay.queueCountMany', { count: 3, bytes: 273 }),
    '3 packets · 273 B',
  );
  assert.equal(
    translate('tr', 'relay.queueCountMany', { count: 3, bytes: 273 }),
    '3 paket · 273 B',
  );
  assert.equal(translate('tr', 'missing.key'), 'missing.key');
  assert.equal(translate('tr', 'common.language'), 'Dil');
  assert.equal(translate('tr', 'common.language', { unused: 1 }), 'Dil');
});

test('normalizeLocale accepts regional tags and rejects unsupported ones', () => {
  assert.equal(normalizeLocale('tr-TR'), 'tr');
  assert.equal(normalizeLocale('EN-us'), 'en');
  assert.equal(normalizeLocale('de-DE'), null);
  assert.equal(normalizeLocale(''), null);
});

test('detectLocale prefers the stored choice, then the browser language', () => {
  assert.equal(detectLocale('en', ['tr-TR']), 'en');
  assert.equal(detectLocale(null, ['tr-TR', 'en']), 'tr');
  assert.equal(detectLocale(undefined, ['de-DE', 'en-GB']), 'en');
  assert.equal(detectLocale(null, ['de-DE']), DEFAULT_LOCALE);
});

test('locale-aware formatters translate labels', () => {
  const en = (key, vars) => translate('en', key, vars);
  const tr = (key, vars) => translate('tr', key, vars);

  assert.equal(formatFloor(0, en), 'Ground floor');
  assert.equal(formatFloor(3, tr), '3. kat');
  assert.equal(formatFloor(-2, tr), 'Bodrum 2');
  assert.equal(formatFloor(null, en), 'Unknown');
  assert.equal(formatCoords(null, null, tr), 'GPS konumu yok');
  assert.equal(formatCoords(37.5753, 37.3229, en), '37.57530, 37.32290');
  assert.equal(formatClock('2026-12-03T09:05:00Z', 'tr').includes(':'), true);
});

test('relative time is localized through Intl', () => {
  const then = '2026-12-03T09:00:00Z';
  const now = Date.parse('2026-12-03T09:03:00Z');
  assert.equal(formatRelative(then, 'tr', now), '3 dakika önce');
  assert.equal(formatRelative(then, 'en', now), '3 minutes ago');
});
