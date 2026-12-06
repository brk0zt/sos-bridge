import fs from 'node:fs';
let s = fs.readFileSync('tmp-visual.mjs','utf8');
s = s.replace("await victim.waitForSelector('.summary-dialog');\nawait victim.waitForFunction(", "await victim.waitForSelector('.summary-dialog');\nawait victim.waitForTimeout(1200);\nawait victim.waitForFunction(");
s = s.replace("await mVictim.waitForSelector('.summary-dialog');\nawait mVictim.waitForFunction(", "await mVictim.waitForSelector('.summary-dialog');\nawait mVictim.waitForTimeout(1200);\nawait mVictim.waitForFunction(");
s = s.replace("await mVictim.screenshot({ path: 'docs/screenshots/app-summary-360.png' });", "await mVictim.waitForTimeout(600);\nawait mVictim.screenshot({ path: 'docs/screenshots/app-summary-360.png' });\nawait mVictim.keyboard.press('Escape');\nawait mVictim.waitForSelector('.summary-dialog', { state: 'detached' });\nawait mVictim.waitForTimeout(400);\nawait mVictim.screenshot({ path: 'docs/screenshots/app-victim-360-full.png', fullPage: true });");
fs.writeFileSync('tmp-visual.mjs', s);
console.log('waits added');
