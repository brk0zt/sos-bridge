import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { useEventStream } from './useSse.js';
import { formatVictimCode, sortAlerts, triageMeta } from './format.js';
import { useI18n } from './i18n.jsx';
import ActivityFeed from './components/ActivityFeed.jsx';
import AlertList from './components/AlertList.jsx';
import DetailPanel from './components/DetailPanel.jsx';
import FailureBanner from './components/FailureBanner.jsx';
import FilterBar from './components/FilterBar.jsx';
import Header from './components/Header.jsx';
import IncidentMap from './components/IncidentMap.jsx';
import SimulatorPanel from './components/SimulatorPanel.jsx';
import StatBar from './components/StatBar.jsx';

const EMPTY_FILTERS = { triage: 'all', bloodType: '', condition: '', search: '' };

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function upsertAlert(alerts, alert) {
  return sortAlerts([alert, ...alerts.filter((item) => item.sosKey !== alert.sosKey)]);
}

export default function App() {
  const { t } = useI18n();
  const [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState(null);
  const [keyInfo, setKeyInfo] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [activity, setActivity] = useState([]);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState(null);
  const [lastSummary, setLastSummary] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [offline, setOffline] = useState(false);
  const now = useNow(1000);
  const statsTimer = useRef(null);
  const statusRef = useRef('connecting');

  // Activity entries keep their key + vars so switching language retranslates
  // the whole feed instead of freezing the old locale in the text.
  const pushActivity = useCallback((entry) => {
    setActivity((previous) =>
      [
        {
          id: globalThis.crypto?.randomUUID?.() ?? String(Date.now() + Math.random()),
          at: new Date().toISOString(),
          ...entry,
        },
        ...previous,
      ].slice(0, 9),
    );
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [alertsResponse, statsResponse] = await Promise.all([api.alerts(), api.stats()]);
      setAlerts(sortAlerts(alertsResponse.alerts));
      setStats(statsResponse);
      setOffline(false);
      return true;
    } catch {
      setOffline(true);
      return false;
    }
  }, []);

  const refreshStats = useCallback(() => {
    clearTimeout(statsTimer.current);
    statsTimer.current = setTimeout(async () => {
      try {
        setStats(await api.stats());
      } catch {
        // The SSE stream will recover, and polling handles a full outage.
      }
    }, 250);
  }, []);

  const status = useEventStream({
    'alert.created': (alert) => {
      setAlerts((previous) => upsertAlert(previous, alert));
      setSelectedId((previous) => previous ?? alert.sosKey);
      pushActivity({
        key: 'dashboard.actDecrypted',
        vars: {
          triage: triageMeta(alert.triage, t).label,
          victim: formatVictimCode(alert.victimId),
        },
        tone: alert.triage,
      });
      refreshStats();
    },
    'alert.updated': (alert) => {
      setAlerts((previous) => upsertAlert(previous, alert));
      refreshStats();
    },
    'ingest.failure': (failure) => {
      pushActivity({
        key: 'dashboard.actRejected',
        vars: { code: failure.code, relay: failure.relayId ?? t('dashboard.unknownRelay') },
        tone: 'critical',
      });
      refreshStats();
    },
    'relay.seen': (relay) => {
      pushActivity({
        key:
          relay.packets === 1
            ? 'dashboard.actRelayForwardedOne'
            : 'dashboard.actRelayForwardedMany',
        vars: { relay: relay.relayId, count: relay.packets },
      });
      refreshStats();
    },
    'store.reset': () => {
      setAlerts([]);
      setSelectedId(null);
      setLastSummary(null);
      pushActivity({ key: 'dashboard.actCleared' });
      refresh();
    },
    'simulation.started': (data) => {
      setSimulating(true);
      setSimError(null);
      pushActivity({
        key: 'dashboard.actDrillStarted',
        vars: { victims: data.victimCount, relays: data.relayCount },
      });
    },
    'simulation.completed': (summary) => {
      setSimulating(false);
      setLastSummary(summary);
      pushActivity({
        key: 'dashboard.actDrillDone',
        vars: { alerts: summary.alertsCreated, duplicates: summary.duplicates },
      });
      refresh();
    },
    'simulation.failed': (data) => {
      setSimulating(false);
      setSimError(data.message ?? t('common.unknown'));
      pushActivity({
        key: 'dashboard.actDrillFailed',
        vars: { message: data.message ?? t('common.unknown') },
        tone: 'critical',
      });
    },
  });

  statusRef.current = status;

  useEffect(() => {
    refresh();
    api.authorityKey().then(setKeyInfo).catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (status === 'live') refresh();
  }, [status, refresh]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (statusRef.current !== 'live') refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => () => clearTimeout(statsTimer.current), []);

  const filtered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (filters.triage !== 'all' && alert.triage !== filters.triage) return false;
      if (filters.bloodType && alert.bloodType !== filters.bloodType) return false;
      if (filters.condition && !alert.chronicConditions.includes(filters.condition)) return false;
      if (search) {
        const haystack = `${alert.victimId} ${alert.victimTag} ${alert.relay.relayId}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
  }, [alerts, filters]);

  const selected =
    filtered.find((alert) => alert.sosKey === selectedId) ?? filtered[0] ?? null;

  async function runSimulation(params) {
    setSimulating(true);
    setSimError(null);
    try {
      const result = await api.simulate(params);
      setLastSummary(result.summary);
      await refresh();
    } catch (error) {
      setSimError(error.message);
      pushActivity({
        key: 'dashboard.actDrillFailed',
        vars: { message: error.message },
        tone: 'critical',
      });
    } finally {
      setSimulating(false);
    }
  }

  async function handleReset() {
    if (!window.confirm(t('dashboard.resetConfirm'))) return;
    setResetting(true);
    try {
      await api.reset();
      setAlerts([]);
      setSelectedId(null);
      setLastSummary(null);
      pushActivity({ key: 'dashboard.actCleared' });
      await refresh();
    } catch (error) {
      pushActivity({
        key: 'dashboard.actResetFailed',
        vars: { message: error.message },
        tone: 'critical',
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="app-shell">
      <Header
        status={offline ? 'reconnecting' : status}
        keyInfo={keyInfo}
        onReset={handleReset}
        resetting={resetting}
        now={now}
      />

      {offline && (
        <div className="offline-banner" role="alert">
          <strong>{t('dashboard.offlineTitle')}</strong> {t('dashboard.offlinePrefix')}{' '}
          <code>npm run dev</code> {t('dashboard.offlineSuffix')}
        </div>
      )}

      <FailureBanner failures={stats?.failures} />

      <main className="workspace">
        <div className="left-column">
          <StatBar stats={stats} />
          <SimulatorPanel
            onRun={runSimulation}
            running={simulating}
            error={simError}
            lastSummary={lastSummary}
          />
          <FilterBar filters={filters} onChange={setFilters} count={filtered.length} />
          <AlertList
            alerts={filtered}
            selectedId={selected?.sosKey}
            onSelect={setSelectedId}
            now={now}
            total={alerts.length}
          />
        </div>

        <div className="right-column">
          <IncidentMap alerts={alerts} selectedId={selected?.sosKey} onSelect={setSelectedId} />
          <div className="lower-grid">
            <DetailPanel alert={selected} />
            <ActivityFeed items={activity} />
          </div>
        </div>
      </main>

      <footer className="app-footer">
        <span>{t('dashboard.footer')}</span>
        <span className="mono">
          {keyInfo?.algorithm ?? t('dashboard.keyLoading')} ·{' '}
          {keyInfo?.keyId ? t('dashboard.keyLabel', { id: keyInfo.keyId }) : '—'}
        </span>
      </footer>
    </div>
  );
}
