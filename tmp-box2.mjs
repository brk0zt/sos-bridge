import { chromium } from 'playwright';
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 360, height: 800 }, locale: 'tr-TR', permissions: ['geolocation'], geolocation: { latitude: 39.9208, longitude: 32.8541, altitude: 900, accuracy: 18 } });
const p = await c.newPage();
await p.goto('http://localhost:5174/?mode=victim');
await p.waitForSelector('.sos-button');
await p.waitForFunction(() => !document.querySelector('.sos-button')?.disabled);
await p.click('.sos-button');
await p.waitForSelector('.summary-dialog');
await p.waitForTimeout(900);
await p.keyboard.press('Escape');
await p.waitForSelector('.summary-dialog', { state: 'detached' });
await p.waitForTimeout(500);
const info = await p.evaluate(() => {
  const sel = ['.app', '.mode-view', '.victim-grid', '.victim-main', '.sos-card', '.sos-wrap', '.sos-button', '.sos-facts', '.sos-caption'];
  const out = {};
  for (const s of sel) {
    const n = document.querySelector(s);
    if (!n) { out[s] = null; continue; }
    const r = n.getBoundingClientRect();
    const cs = getComputedStyle(n);
    out[s] = { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), pad: cs.padding, mar: cs.margin, transform: cs.transform, overflow: cs.overflow, position: cs.position };
  }
  out.scroll = { x: scrollX, y: scrollY, docW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth, active: document.activeElement?.className };
  return out;
});
console.log(JSON.stringify(info, null, 2));
await b.close();
