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
  const n = document.querySelector('.sos-wrap');
  const cs = getComputedStyle(n);
  const rules = [];
  for (const sheet of document.styleSheets) {
    let list;
    try { list = sheet.cssRules; } catch { continue; }
    for (const r of list) {
      if (r.selectorText && r.selectorText.includes('.sos-wrap')) {
        rules.push({ sel: r.selectorText, css: r.style.cssText });
      }
    }
  }
  return {
    left: cs.left, right: cs.right, top: cs.top, bottom: cs.bottom,
    marginLeft: cs.marginLeft, marginRight: cs.marginRight,
    inset: cs.inset, translate: cs.translate, scale: cs.scale, rotate: cs.rotate,
    order: cs.order, alignSelf: cs.alignSelf, flex: cs.flex,
    parentDisplay: getComputedStyle(n.parentElement).display,
    parentPad: getComputedStyle(n.parentElement).padding,
    rules,
  };
});
console.log(JSON.stringify(info, null, 2));
await b.close();
