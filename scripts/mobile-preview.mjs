#!/usr/bin/env node
/**
 * Phone preview on the desktop.
 *
 * Opens a Pixel 7 sized Chromium window with three tabs:
 *   1. Victim  (/?mode=victim)
 *   2. Relay   (/?mode=relay)
 *   3. Authority dashboard
 *
 * Victim and relay live in the same browser profile, which is what the mock
 * BLE (BroadcastChannel) needs. The window stays open until you close it.
 *
 * Usage: `npm run preview:mobile` (the dev servers must be running).
 */
import { chromium, devices } from 'playwright';

const APP_URL = process.env.APP_URL ?? 'http://localhost:5174';
const DASHBOARD_URL = process.env.DASHBOARD_URL ?? 'http://localhost:5173';
const HEALTH_URL = process.env.HEALTH_URL ?? 'http://localhost:4000/health';
const LOCALE = process.env.PREVIEW_LOCALE ?? 'tr';

const STORAGE_KEYS = {
  5174: 'sos.locale',
  5173: 'sos.dashboard.locale',
};

async function waitFor(url, label) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The dev server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    `${label} (${url}) 60 saniye içinde yanıt vermedi. Önce "npm run dev" çalıştır.`,
  );
}

await Promise.all([
  waitFor(HEALTH_URL, 'API'),
  waitFor(APP_URL, 'Uygulama'),
  waitFor(DASHBOARD_URL, 'Panel'),
]);

const browser = await chromium.launch({
  headless: false,
  args: ['--window-size=436,1010', '--window-position=120,40'],
});

const context = await browser.newContext({
  ...devices['Pixel 7'],
  locale: 'tr-TR',
  timezoneId: 'Europe/Istanbul',
});

// Only fill in a default; a choice made with the in-app TR/EN switch wins.
await context.addInitScript(
  ({ keys, locale }) => {
    const key = keys[location.port];
    if (!key) return;
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, locale);
    } catch {
      // Storage can be unavailable; the app still detects the browser locale.
    }
  },
  { keys: STORAGE_KEYS, locale: LOCALE },
);

const tabs = [
  { label: 'Mağdur uygulaması', url: `${APP_URL}/?mode=victim` },
  { label: 'Röle uygulaması', url: `${APP_URL}/?mode=relay` },
  { label: 'Otorite paneli', url: DASHBOARD_URL },
];

const pages = [];
for (const tab of tabs) {
  const page = await context.newPage();
  await page.goto(tab.url);
  pages.push(page);
}
await pages[0].bringToFront();

console.log(`
SOS Bridge · telefon önizlemesi
  Pixel 7 · 412×915 · dokunmatik · ${LOCALE.toUpperCase()}

  Sekmeler:
    1) Mağdur uygulaması  — SOS'a bas
    2) Röle uygulaması    — yakalanan paketler ve çevrimdışı kuyruk
    3) Otorite paneli     — çözülen uyarılar (Critical önce)

  Akış: Mağdur'da SOS → Röle sekmesi paketi alır → "Şimdi gönder"
        → Panel sekmesinde uyarı görünür.
  Röle sekmesinde "Uydu bağlantısı"nı kapatıp kuyruğu test edebilirsin.

  Pencereyi kapatınca önizleme kapanır.
`);

const closed = new Promise((resolve) => browser.on('disconnected', resolve));
process.on('SIGINT', async () => {
  await browser.close().catch(() => {});
});
await closed;
