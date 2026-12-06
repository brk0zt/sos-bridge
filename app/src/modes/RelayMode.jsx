import { useState } from 'react';
import CaptureList from '../components/CaptureList.jsx';
import LinkToggle from '../components/LinkToggle.jsx';
import QueuePanel from '../components/QueuePanel.jsx';
import { useRelayStation } from '../hooks/useRelayStation.js';
import { formatDistance } from '@sos-bridge/protocol';
import { formatClock } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

export default function RelayMode({ now }) {
  const [online, setOnline] = useState(true);
  const station = useRelayStation({ online });
  const { t, locale } = useI18n();

  return (
    <div className="mode-view relay-view">
      <header className="mode-head">
        <div>
          <span className="eyebrow">{t('relay.eyebrow')}</span>
          <h1>{t('relay.title')}</h1>
          <p className="mode-lede">{t('relay.lede')}</p>
        </div>
        <div className="node-id">
          <span>{t('relay.node')}</span>
          <strong className="mono">{station.relayId}</strong>
        </div>
      </header>

      <div className="relay-grid">
        <div className="relay-main">
          <LinkToggle online={online} onChange={setOnline} />
          <CaptureList packets={station.packets} now={now} />
          <QueuePanel
            queue={station.queue}
            batches={station.batches}
            queueBytes={station.queueBytes}
            sending={station.sending}
            online={online}
            error={station.error}
            onFlush={station.flush}
            onClear={station.clearQueue}
          />
        </div>

        <aside className="relay-side">
          <section className="card relay-stat-card">
            <h2>{t('relay.bridgeStatus')}</h2>
            <div className="relay-stats">
              <div>
                <span>{t('relay.captures')}</span>
                <strong className="mono">{station.packets.length}</strong>
              </div>
              <div>
                <span>{t('relay.inQueue')}</span>
                <strong className="mono">{station.queue.length}</strong>
              </div>
              <div>
                <span>{t('relay.forwarded')}</span>
                <strong className="mono">
                  {station.batches.reduce((sum, batch) => sum + batch.count, 0)}
                </strong>
              </div>
              <div>
                <span>{t('relay.decryptedByUs')}</span>
                <strong className="mono text-conscious">0</strong>
              </div>
            </div>
            <p className="sensor-note">
              {station.batches[0]
                ? t('relay.lastFlushAt', {
                    time: formatClock(station.batches[0].at, locale),
                  })
                : t('relay.lastFlushNever')}
              {' · '}
              {t('relay.nearest', {
                distance: station.packets[0]?.distanceM
                  ? formatDistance(station.packets[0].distanceM)
                  : '—',
              })}
            </p>
          </section>

          <section className="card relay-explain-card">
            <h2>{t('relay.whySafe')}</h2>
            <ul className="relay-explain-list">
              <li>
                <strong>{t('relay.zeroKnowledgeTitle')}</strong> {t('relay.zeroKnowledgeBody')}
              </li>
              <li>
                <strong>{t('relay.storeForwardTitle')}</strong> {t('relay.storeForwardBody')}
              </li>
              <li>
                <strong>{t('relay.noIdentityTitle')}</strong> {t('relay.noIdentityBody')}
              </li>
            </ul>
          </section>

          <section className="card relay-explain-card">
            <h2>{t('relay.demoTips')}</h2>
            <ol className="relay-tips">
              <li>{t('relay.tip1')}</li>
              <li>{t('relay.tip2')}</li>
              <li>{t('relay.tip3')}</li>
              <li>{t('relay.tip4')}</li>
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
