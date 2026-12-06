import fs from 'node:fs';
let p = 'app/src/modes/VictimMode.jsx';
let s = fs.readFileSync(p,'utf8');
const a = `            <div className="card-head">
              <span className="section-mark" title={t('victim.sensors')}>
                <Icon name="pulse" size={18} />
              </span>
              <span className="sr-only">{t('victim.sensors')}</span>
              <span className="pill">
                {gpsStatus === 'ok'
                  ? t('victim.freshFix')
                  : fix
                    ? t('victim.cachedGps')
                    : t('sensor.noFix')}
              </span>
            </div>`;
const b = `            <div className="card-head">
              <span className="section-mark" title={t('victim.sensors')}>
                <Icon name="pulse" size={18} />
              </span>
              <span className="sr-only">{t('victim.sensors')}</span>
            </div>`;
if (!s.includes(a)) { console.error('MISS victim head'); process.exitCode=1; }
else s = s.replace(a,b);
fs.writeFileSync(p,s);

p = 'app/src/styles.css';
s = fs.readFileSync(p,'utf8');
const needle = `.summary-bento > .bento-tile:nth-child(1) .sent-triage {
  border-color: rgba(27, 10, 2, 0.34);
  background: rgba(27, 10, 2, 0.14);
}`;
const repl = `.summary-bento > .bento-tile:nth-child(1) .sent-triage {
  border-color: transparent;
  background: rgba(27, 10, 2, 0.62);
  color: #fff;
}

.summary-bento > .bento-tile:nth-child(1) .sent-triage i {
  box-shadow: none;
}`;
if (!s.includes(needle)) { console.error('MISS css'); process.exitCode=1; }
else s = s.replace(needle, repl);
fs.writeFileSync(p,s);

p = 'i18n/src/tr.js';
s = fs.readFileSync(p,'utf8');
s = s.replace("    hintFailed: 'kimlik doğrulama başarısız',", "    hintFailed: 'doğrulanamadı',");
fs.writeFileSync(p,s);

p = 'i18n/src/en.js';
s = fs.readFileSync(p,'utf8');
s = s.replace("    hintFailed: 'failed authentication',", "    hintFailed: 'verification failed',");
fs.writeFileSync(p,s);
console.log('polish applied');
