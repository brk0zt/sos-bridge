import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function StatBar({ stats }) {
  const { t } = useI18n();
  const byTriage = stats?.alerts?.byTriage;
  const packets = stats?.packets;

  const cards = [
    {
      key: 'critical',
      icon: 'alert',
      label: t('triage.critical'),
      value: byTriage?.critical ?? '—',
      hint: t('dashboard.hintImmediate'),
    },
    {
      key: 'injured',
      icon: 'medic',
      label: t('triage.injured'),
      value: byTriage?.injured ?? '—',
      hint: t('dashboard.hintTreatment'),
    },
    {
      key: 'conscious',
      icon: 'check',
      label: t('triage.conscious'),
      value: byTriage?.conscious ?? '—',
      hint: t('dashboard.hintStable'),
    },
    {
      key: 'packets',
      icon: 'satellite',
      label: t('dashboard.decrypted'),
      value: packets?.decrypted ?? '—',
      hint: t('dashboard.hintPackets', { count: packets?.packetsReceived ?? 0 }),
    },
    {
      key: 'relays',
      icon: 'radio',
      label: t('dashboard.relays'),
      value: stats?.relays?.length ?? '—',
      hint: t('dashboard.hintRelays'),
    },
    {
      key: 'failed',
      icon: 'shield',
      label: t('dashboard.rejected'),
      value: packets?.failed ?? '—',
      hint: t('dashboard.hintFailed'),
      danger: (packets?.failed ?? 0) > 0,
    },
  ];

  return (
    <section className="stat-strip" aria-label={t('dashboard.incidentSummary')}>
      {cards.map((card) => (
        <article
          key={card.key}
          className={`stat-card stat-${card.key} ${card.danger ? 'is-danger' : ''}`}
          title={card.label}
        >
          <span className="stat-top">
            <span className="stat-icon" aria-hidden="true">
              <Icon name={card.icon} size={16} />
            </span>
            <span className="stat-label">{card.label}</span>
          </span>
          <strong className="stat-value mono">{card.value}</strong>
          <span className="stat-hint">{card.hint}</span>
        </article>
      ))}
    </section>
  );
}
