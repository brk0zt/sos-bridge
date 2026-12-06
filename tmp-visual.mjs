import { chromium } from 'playwright';

const APP = 'http://localhost:5174';
const DASH = 'http://localhost:5173';
const API = 'http://localhost:4000';

const reset = await fetch(`${API}/api/admin/reset`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{}',
});
if (!reset.ok) throw new Error(`reset failed: ${reset.status}`);

const errors = [];
function watch(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${label}: ${String(e)}`));
}

const browser = await chromium.launch();

const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: 'tr-TR',
  permissions: ['geolocation'],
  geolocation: { latitude: 39.9208, longitude: 32.8541, altitude: 900, accuracy: 14 },
});

const victim = await context.newPage();
watch(victim, 'victim');
await victim.goto(`${APP}/?mode=victim`);
await victim.waitForSelector('.sos-button');
await victim.waitForFunction(
  () => document.querySelector('.sensor-card .sensor-status')?.textContent?.includes('Yeni GPS'),
  null,
  { timeout: 20000 },
);

const auto = await victim.evaluate(() => {
  const blocks = [...document.querySelectorAll('.sensor-block')];
  const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
  return {
    status: document.querySelector('.sensor-card .sensor-status')?.textContent?.trim(),
    coords: document.querySelector('.sensor-value')?.textContent?.trim(),
    altitude: blocks[2]?.querySelector('.sensor-badge')?.textContent?.trim(),
    altitudeNote: blocks[2]?.querySelector('.sensor-note')?.textContent?.trim(),
    sosBg: bg('.sos-card'),
    triageBg: bg('.triage-card'),
    sensorBg: bg('.sensor-card'),
    visibleH2: [...document.querySelectorAll('h2')].filter((h) => h.offsetParent !== null).map((h) => h.textContent.trim()),
    forbidden: /AES|GCM|X25519|HKDF|91 B|24 B|anahtar [0-9a-f]/i.test(document.body.innerText),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
await victim.screenshot({ path: 'docs/screenshots/app-victim.png' });

await victim.locator('.triage-option', { hasText: 'Kritik' }).click();
await victim.locator('.condition-chip', { hasText: 'Astım' }).click();
await victim.click('.sos-button');
await victim.waitForSelector('.summary-dialog');
await victim.waitForTimeout(1200);
await victim.waitForFunction(
  () => {
    const tiles = [...document.querySelectorAll('.mini-map-tile')];
    return tiles.length > 0 && tiles.every((img) => img.complete && img.naturalWidth > 0);
  },
  null,
  { timeout: 20000 },
);

const summary = await victim.evaluate(() => ({
  tiles: [...document.querySelectorAll('.bento-tile')].map((n) => ({
    bg: getComputedStyle(n).backgroundColor,
    width: Math.round(n.getBoundingClientRect().width),
  })),
  triage: document.querySelector('.sent-triage')?.textContent?.trim(),
  coords: document.querySelector('.bento-coords')?.textContent?.trim(),
  forbidden: /AES|GCM|X25519|HKDF|anahtar [0-9a-f]/i.test(document.body.innerText),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
await victim.screenshot({ path: 'docs/screenshots/app-summary.png' });
await victim.keyboard.press('Escape');
await victim.waitForSelector('.summary-dialog', { state: 'detached' });
await victim.waitForSelector('.receipt-card');

const receipt = await victim.evaluate(() => ({
  text: document.querySelector('.receipt-card')?.innerText.replace(/\s+/g, ' ').trim(),
  forbidden: /AES|GCM|X25519|HKDF|24 B|91 B|şifreli metin/i.test(document.body.innerText),
}));
await victim.screenshot({ path: 'docs/screenshots/app-receipt.png' });

// Relay: same browser profile, should capture and forward.
const relay = await context.newPage();
watch(relay, 'relay');
await relay.goto(`${APP}/?mode=relay`);
await relay.waitForSelector('.capture-row', { timeout: 15000 });
await relay.waitForFunction(
  () => document.querySelector('.capture-row')?.classList.contains('is-forwarded'),
  null,
  { timeout: 20000 },
);
await relay.screenshot({ path: 'docs/screenshots/app-relay.png' });
const relayState = await relay.evaluate(() => ({
  captures: document.querySelectorAll('.capture-row').length,
  status: document.querySelector('.capture-status')?.textContent?.trim(),
  visibleH2: [...document.querySelectorAll('h2')].filter((h) => h.offsetParent !== null).map((h) => h.textContent.trim()),
  forbidden: /AES|GCM|X25519|HKDF|anahtar [0-9a-f]/i.test(document.body.innerText),
  linkBg: getComputedStyle(document.querySelector('.link-toggle')).backgroundColor,
  statBg: getComputedStyle(document.querySelector('.relay-stat-card')).backgroundColor,
}));

// Dashboard live alert.
const dash = await context.newPage();
watch(dash, 'dashboard');
await dash.goto(DASH);
await dash.waitForSelector('.alert-card', { timeout: 20000 });
await dash.waitForTimeout(800);
const dashState = await dash.evaluate(() => ({
  cards: document.querySelectorAll('.alert-card').length,
  criticalBg: getComputedStyle(document.querySelector('.stat-critical')).backgroundColor,
  packetsBg: getComputedStyle(document.querySelector('.stat-packets')).backgroundColor,
  detailBg: getComputedStyle(document.querySelector('.detail-panel')).backgroundColor,
  simBg: getComputedStyle(document.querySelector('.sim-panel')).backgroundColor,
  visibleH2: [...document.querySelectorAll('h2')].filter((h) => h.offsetParent !== null).map((h) => h.textContent.trim()),
  forbidden: /AES|GCM|X25519|HKDF/i.test(document.body.innerText),
  keyVisible: /anahtar [0-9a-f]/i.test(document.body.innerText),
  overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
await dash.screenshot({ path: 'docs/screenshots/dashboard-live.png' });

// Drill for the colourful populated shot.
await dash.locator('.preset-button').first().click();
await dash.locator('.simulate-button').click();
await dash.waitForSelector('.sim-summary', { timeout: 30000 });
await dash.waitForTimeout(900);
const drill = await dash.evaluate(() => ({
  cards: document.querySelectorAll('.alert-card').length,
  summary: document.querySelector('.sim-summary')?.textContent?.replace(/\s+/g, ' ').trim(),
  failures: document.querySelectorAll('.failure-banner').length,
}));
await dash.screenshot({ path: 'docs/screenshots/dashboard-tr.png' });

// English round trip for screenshots and dictionary wiring.
await dash.locator('.locale-switch button', { hasText: 'EN' }).click();
await dash.waitForTimeout(500);
await dash.screenshot({ path: 'docs/screenshots/dashboard-en.png' });

// Narrow victim view: 360 px.
const mobile = await browser.newContext({
  viewport: { width: 360, height: 800 },
  locale: 'tr-TR',
  permissions: ['geolocation'],
  geolocation: { latitude: 39.9208, longitude: 32.8541, altitude: 900, accuracy: 18 },
});
const mVictim = await mobile.newPage();
watch(mVictim, 'mobile');
await mVictim.goto(`${APP}/?mode=victim`);
await mVictim.waitForSelector('.sos-button');
await mVictim.waitForFunction(
  () => !document.querySelector('.sos-button')?.disabled,
  null,
  { timeout: 20000 },
);
await mVictim.screenshot({ path: 'docs/screenshots/app-victim-360.png' });
await mVictim.click('.sos-button');
await mVictim.waitForSelector('.summary-dialog');
await mVictim.waitForTimeout(1200);
await mVictim.waitForFunction(
  () => {
    const tiles = [...document.querySelectorAll('.mini-map-tile')];
    return tiles.length > 0 && tiles.every((img) => img.complete && img.naturalWidth > 0);
  },
  null,
  { timeout: 20000 },
);
const mobileSummary = await mVictim.evaluate(() => ({
  tiles: [...document.querySelectorAll('.bento-tile')].map((n) => Math.round(n.getBoundingClientRect().width)),
  dialog: Math.round(document.querySelector('.summary-dialog').getBoundingClientRect().width),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
await mVictim.waitForTimeout(600);
await mVictim.screenshot({ path: 'docs/screenshots/app-summary-360.png' });
await mVictim.keyboard.press('Escape');
await mVictim.waitForSelector('.summary-dialog', { state: 'detached' });
await mVictim.waitForTimeout(400);
const mobileLayout = await mVictim.evaluate(() => {
  window.scrollTo(0, 0);
  const rect = (sel) => {
    const n = document.querySelector(sel);
    return n ? { l: Math.round(n.getBoundingClientRect().left), r: Math.round(n.getBoundingClientRect().right), w: Math.round(n.getBoundingClientRect().width) } : null;
  };
  return {
    scrollX: window.scrollX,
    card: rect('.sos-card'),
    button: rect('.sos-button'),
    caption: rect('.sos-caption'),
    facts: rect('.sos-facts'),
    docW: document.documentElement.scrollWidth,
  };
});
await mVictim.screenshot({ path: 'docs/screenshots/app-victim-360-full.png', fullPage: true });

console.log(JSON.stringify({ auto, summary, receipt, relayState, dashState, drill, mobileSummary, mobileLayout, errors }, null, 2));
await browser.close();
