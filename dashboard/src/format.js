import { formatClock, formatDateTime, formatRelative } from '@sos-bridge/i18n';

export const TRIAGE = {
  critical: { rank: 2, tone: 'critical' },
  injured: { rank: 1, tone: 'injured' },
  conscious: { rank: 0, tone: 'conscious' },
};

export function formatVictimCode(hex = '') {
  return hex.replace(/(.{4})(?=.)/g, '$1-');
}

export function sortAlerts(alerts) {
  return [...alerts].sort((a, b) => {
    if (b.triageRank !== a.triageRank) return b.triageRank - a.triageRank;
    if (a.createdAtEpoch !== b.createdAtEpoch) return a.createdAtEpoch - b.createdAtEpoch;
    return a.receivedAt.localeCompare(b.receivedAt);
  });
}

export function triageMeta(triage, t) {
  const meta = TRIAGE[triage];
  return {
    label: t(`triage.${triage}`),
    rank: meta?.rank ?? 0,
    tone: meta?.tone ?? 'conscious',
  };
}

export { formatClock, formatDateTime, formatRelative };
