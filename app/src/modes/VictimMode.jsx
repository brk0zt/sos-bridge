import { useEffect, useRef, useState } from 'react';
import {
  chunkEnvelope,
  deriveVictimId,
  encodeSOSPayload,
  estimateFloor,
  pressureToAltitudeM,
  publicKeyFromBase64Url,
  sealSOSPayload,
  toBase64Url,
  toHex,
} from '@sos-bridge/protocol';
import { mockBle } from '../ble/mockBus.js';
import BloodTypeSelect from '../components/BloodTypeSelect.jsx';
import ConditionChips from '../components/ConditionChips.jsx';
import PayloadReceipt from '../components/PayloadReceipt.jsx';
import SensorPanel from '../components/SensorPanel.jsx';
import SosButton from '../components/SosButton.jsx';
import SosSummary from '../components/SosSummary.jsx';
import TriagePicker from '../components/TriagePicker.jsx';
import { useBattery } from '../hooks/useBattery.js';
import { useGeolocation } from '../hooks/useGeolocation.js';
import { useWakeLock } from '../hooks/useWakeLock.js';
import { useI18n } from '../i18n.jsx';
import { formatCode } from '../lib/format.js';
import { readString, writeString } from '../lib/storage.js';

const MAX_REPEATS = 10;
const REPEAT_MS = 30_000;

function getDeviceUuid() {
  const existing = readString('sos.deviceUuid');
  if (existing) return existing;
  const uuid = globalThis.crypto?.randomUUID?.() ?? `demo-${Date.now()}`;
  writeString('sos.deviceUuid', uuid);
  return uuid;
}

export default function VictimMode({ authority, lowPower }) {
  const { t } = useI18n();
  const [uuid] = useState(getDeviceUuid);
  const [victimId, setVictimId] = useState(null);
  const [triage, setTriage] = useState('injured');
  const [bloodType, setBloodType] = useState('unknown');
  const [conditions, setConditions] = useState([]);
  const [battery, setBattery] = useState(62);
  const [batteryTouched, setBatteryTouched] = useState(false);
  const [pressure, setPressure] = useState('940');
  const [altitudeM, setAltitudeM] = useState(() => String(Math.round(pressureToAltitudeM(940))));
  const [receipt, setReceipt] = useState(null);
  const [sendSeq, setSendSeq] = useState(0);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [repeatCount, setRepeatCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);

  const activeSos = useRef(null);
  const sendSosRef = useRef(null);
  const { fix, status: gpsStatus, request, setManual } = useGeolocation();
  const { pct: deviceBattery, supported: batterySupported } = useBattery();
  useWakeLock(!lowPower);

  useEffect(() => {
    let cancelled = false;
    deriveVictimId(uuid)
      .then((id) => {
        if (!cancelled) setVictimId(id);
      })
      .catch((error) => {
        if (!cancelled) {
          setSendError({ key: 'victim.errDerive', vars: { message: error.message } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uuid]);

  useEffect(() => {
    if (!batteryTouched && deviceBattery !== null) setBattery(deviceBattery);
  }, [batteryTouched, deviceBattery]);

  useEffect(() => {
    if (lowPower) setRepeat(false);
  }, [lowPower]);

  async function sendSos(options = {}) {
    const isRepeat = options.isRepeat === true;
    if (!authority.publicKey || !victimId) {
      setSendError({ key: 'victim.errNoKey' });
      return;
    }

    const snapshot = isRepeat ? activeSos.current?.payload : null;
    const payload =
      snapshot ??
      {
        victimId,
        triage,
        bloodType,
        chronicConditions: conditions,
        batteryPct: Number.isFinite(battery) ? battery : null,
        lat: fix?.lat ?? null,
        lng: fix?.lng ?? null,
        altitudeM: altitudeM === '' ? null : Number(altitudeM),
        createdAt: Date.now(),
      };

    if (!isRepeat && activeSos.current === null) activeSos.current = { payload };
    if (isRepeat && !activeSos.current) return;

    setSending(true);
    setSendError(null);

    try {
      const publicKey = publicKeyFromBase64Url(authority.publicKey);
      const envelope = await sealSOSPayload(payload, publicKey);
      const { frames, packetId, frameCount } = chunkEnvelope(envelope);
      const packetIdHex = packetId.toString(16).padStart(4, '0');
      const sentAt = new Date().toISOString();

      const broadcast = {
        packetId: packetIdHex,
        tag: toHex(envelope.slice(3, 7)),
        frames: frames.map((frame) => toBase64Url(frame)),
        envelope: toBase64Url(envelope),
        rssiHint: -55 - Math.round(Math.random() * 28),
        sentAt,
      };
      mockBle.publish(broadcast);

      if (!isRepeat) {
        activeSos.current = { payload };
        setRepeatCount(0);
      } else {
        setRepeatCount((count) => count + 1);
      }

      const payloadBytes = encodeSOSPayload(payload);
      setReceipt({
        ...broadcast,
        frameCount,
        envelopeBytes: envelope.length,
        payloadBytes: payloadBytes.length,
        envelopeHex: toHex(envelope),
        triage: payload.triage,
        floor: estimateFloor(payload.altitudeM, authority.groundAltitudeM),
        snapshot: payload,
      });
      if (!isRepeat) setSendSeq((value) => value + 1);
      if (!isRepeat) setSummaryOpen(true);
    } catch (error) {
      setSendError({ key: 'victim.errSeal', vars: { message: error.message } });
    } finally {
      setSending(false);
    }
  }

  sendSosRef.current = sendSos;

  useEffect(() => {
    if (!repeat) return undefined;
    if (repeatCount >= MAX_REPEATS) {
      setRepeat(false);
      return undefined;
    }
    const timer = setInterval(() => sendSosRef.current?.({ isRepeat: true }), REPEAT_MS);
    return () => clearInterval(timer);
  }, [repeat, repeatCount]);

  function toggleRepeat() {
    if (lowPower) return;
    setRepeat((value) => !value);
  }

  const ready = Boolean(victimId) && authority.status === 'ready';

  return (
    <div className="mode-view victim-view">
      <header className="mode-head">
        <div>
          <span className="eyebrow">{t('victim.eyebrow')}</span>
          <h1>{t('victim.title')}</h1>
          <p className="mode-lede">{t('victim.lede')}</p>
        </div>
        <div className="node-id">
          <span>{t('victim.node')}</span>
          <strong className="mono">
            {victimId ? formatCode(toHex(victimId)) : t('victim.deriving')}
          </strong>
        </div>
      </header>

      {authority.status === 'error' && (
        <div className="banner banner-error" role="alert">
          <strong>{t('victim.keyErrorTitle')}</strong> {t('victim.keyErrorPrefix')}{' '}
          <code>npm run dev</code> {t('victim.keyErrorSuffix')}
          {authority.error ? ` (${authority.error})` : ''}
        </div>
      )}
      {authority.degraded && (
        <div className="banner banner-warn">
          {t('victim.degraded', {
            source:
              authority.source === 'env'
                ? t('victim.sourceBuildTime')
                : t('victim.sourceCached'),
            keyId: authority.keyId,
          })}
        </div>
      )}

      <div className="victim-grid">
        <div className="victim-main">
          <section className="card sos-card">
            <div className="sos-card-head">
              <span className="field-label">{t('victim.emergencyBroadcast')}</span>
              <span className="pill">
                {authority.status === 'ready'
                  ? t('victim.keyReady', { keyId: authority.keyId })
                  : t('victim.keyOffline')}
              </span>
            </div>

            <SosButton
              onClick={() => sendSos()}
              disabled={!ready}
              sending={sending}
              triageLabel={t(`triage.${triage}`)}
            />

            <div className="sos-facts">
              <span className="mono">{t('victim.factPayload')}</span>
              <span className="mono">{t('victim.factSealed')}</span>
              <span className="mono">{t('victim.factFrames')}</span>
              <span className="mono">AES-256-GCM</span>
            </div>

            {sendError && (
              <p className="relay-error" role="alert">
                {t(sendError.key, sendError.vars)}
              </p>
            )}
          </section>

          {receipt && (
            <PayloadReceipt
              key={sendSeq}
              receipt={receipt}
              repeat={repeat}
              onToggleRepeat={toggleRepeat}
              repeatCount={repeatCount}
              maxRepeats={MAX_REPEATS}
            />
          )}
        </div>

        <div className="victim-side">
          <section className="card triage-card">
            <div className="card-head">
              <h2>{t('victim.medicalTriage')}</h2>
            </div>
            <TriagePicker value={triage} onChange={setTriage} disabled={sending} />
            <BloodTypeSelect value={bloodType} onChange={setBloodType} disabled={sending} />
            <div className="conditions-block">
              <span className="field-label">{t('conditions.label')}</span>
              <ConditionChips value={conditions} onChange={setConditions} disabled={sending} />
            </div>
          </section>

          <section className="card sensor-card">
            <div className="card-head">
              <h2>{t('victim.sensors')}</h2>
              <span className="pill">
                {gpsStatus === 'ok'
                  ? t('victim.freshFix')
                  : fix
                    ? t('victim.cachedGps')
                    : t('sensor.noFix')}
              </span>
            </div>
            <SensorPanel
              fix={fix}
              gpsStatus={gpsStatus}
              onLocate={request}
              onManualFix={setManual}
              batteryPct={battery}
              onBatteryChange={(value) => {
                setBatteryTouched(true);
                setBattery(value);
              }}
              batterySupported={batterySupported}
              pressure={pressure}
              onPressureChange={setPressure}
              altitudeM={altitudeM}
              onAltitudeChange={setAltitudeM}
              groundAltitudeM={authority.groundAltitudeM}
            />
          </section>
        </div>
      </div>

      {summaryOpen && receipt && (
        <SosSummary
          key={sendSeq}
          receipt={receipt}
          fix={fix}
          lowPower={lowPower}
          onClose={() => setSummaryOpen(false)}
        />
      )}
    </div>
  );
}
