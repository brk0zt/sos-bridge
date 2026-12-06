import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { formatClock, formatCoords, formatFloor } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import MiniMap from './MiniMap.jsx';
import { useI18n } from '../i18n.jsx';

/**
 * Post-SOS summary dialog.
 *
 * Opens after a manual broadcast and reveals what was actually sealed as a bento
 * grid: triage, sensors and a wide location tile. Values are labelled by icons
 * (with tooltips and visually hidden text) so the card stays scannable.
 * Keyed by `sendSeq` in VictimMode, so a new send remounts and replays the stagger.
 */
export default function SosSummary({ receipt, fix, lowPower, onClose }) {
  const { t, locale } = useI18n();
  const dialogRef = useRef(null);
  const snapshot = receipt.snapshot ?? {};
  const triage = snapshot.triage ?? 'injured';

  const hasFix = Number.isFinite(snapshot.lat) && Number.isFinite(snapshot.lng);
  const conditions = snapshot.chronicConditions ?? [];
  const blood =
    !snapshot.bloodType || snapshot.bloodType === 'unknown'
      ? t('common.unknown')
      : snapshot.bloodType;
  const battery = Number.isFinite(snapshot.batteryPct) ? `${Math.round(snapshot.batteryPct)}%` : '—';
  const altitude = Number.isFinite(snapshot.altitudeM)
    ? `${Math.round(snapshot.altitudeM)} m`
    : '—';
  const accuracy = fix?.accuracy ? t('sensor.accuracy', { m: fix.accuracy }) : null;
  const source =
    fix?.source === 'manual' ? t('summary.sourceManual') : t('summary.sourceDevice');

  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      // StrictMode mounts effects twice, so `previous` can already be <body>
      // on the second pass. Fall back to the SOS trigger in that case.
      const target =
        previous instanceof HTMLElement && previous !== document.body && previous.isConnected
          ? previous
          : document.querySelector('.sos-button');
      target?.focus?.();
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        if (document.querySelector('.receipt-overlay')) return;
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = dialogRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;
      const list = [...focusables];
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className={`summary-overlay ${lowPower ? 'is-low-power' : ''}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="summary-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sos-summary-title"
        tabIndex={-1}
      >
        <header className="summary-head">
          <span className="summary-mark" aria-hidden="true">
            <Icon name="lock" size={17} />
          </span>
          <h2 id="sos-summary-title" className="summary-title">
            {t('receipt.title')}
          </h2>
          <button
            type="button"
            className="summary-close"
            onClick={onClose}
            aria-label={t('summary.close')}
          >
            <Icon name="close" size={17} />
          </button>
        </header>

        <div className="summary-bento">
          <section
            className="bento-tile"
            style={{ '--i': 0 }}
            aria-label={t('victim.medicalTriage')}
          >
            <div className="bento-tile-head">
              <span className="bento-icon" aria-hidden="true">
                <Icon name="medic" size={15} />
              </span>
              <span className={`sent-triage tone-${triage}`}>
                <i aria-hidden="true" />
                {t(`triage.${triage}`)}
              </span>
            </div>

            <div className="bento-metric" title={t('blood.label')}>
              <Icon name="droplet" size={15} />
              <span className="bento-label">{t('blood.label')}</span>
              <strong className="bento-value mono">{blood}</strong>
            </div>

            <div
              className="bento-metric bento-conditions"
              title={conditions.length > 0 ? t('conditions.label') : t('summary.noConditions')}
            >
              <Icon name={conditions.length > 0 ? 'pulse' : 'check'} size={15} />
              {conditions.length > 0 ? (
                <>
                  <span className="sr-only">{t('conditions.label')}</span>
                  <span className="sent-tags">
                    {conditions.map((condition) => (
                      <span key={condition} className="sent-tag">
                        {t(`conditions.${condition}`)}
                      </span>
                    ))}
                  </span>
                </>
              ) : (
                <>
                  <span className="sr-only">{t('summary.noConditions')}</span>
                  <span className="bento-dash" aria-hidden="true">
                    —
                  </span>
                </>
              )}
            </div>
          </section>

          <section
            className="bento-tile bento-sensors"
            style={{ '--i': 1 }}
            aria-label={t('summary.sensors')}
          >
            <div className="bento-stat" title={t('sensor.battery')}>
              <Icon name="battery" size={16} />
              <span className="sr-only">{t('sensor.battery')}</span>
              <strong className="mono">{battery}</strong>
            </div>
            <div className="bento-stat" title={t('sensor.altitude')}>
              <Icon name="altitude" size={16} />
              <span className="sr-only">{t('sensor.altitude')}</span>
              <strong className="mono">{altitude}</strong>
            </div>
            <div className="bento-stat" title={t('summary.floor')}>
              <Icon name="floor" size={16} />
              <span className="sr-only">{t('summary.floor')}</span>
              <strong>{formatFloor(receipt.floor, t)}</strong>
            </div>
          </section>

          <section
            className="bento-tile bento-wide bento-location"
            style={{ '--i': 2 }}
            aria-label={t('sensor.location')}
          >
            {hasFix && (
              <div className="bento-tile-head">
                <span className="bento-head-group">
                  <span className="bento-icon" aria-hidden="true">
                    <Icon name="pin" size={15} />
                  </span>
                  <span className="bento-source" title={source}>
                    <Icon name={fix?.source === 'manual' ? 'pencil' : 'signal'} size={13} />
                    <span>{source}</span>
                  </span>
                </span>
                {accuracy && (
                  <span
                    className="bento-accuracy mono"
                    title={t('sensor.accuracy', { m: fix.accuracy })}
                  >
                    {accuracy}
                  </span>
                )}
              </div>
            )}

            {hasFix ? (
              <>
                <MiniMap lat={snapshot.lat} lng={snapshot.lng} />
                <p className="bento-coords mono">
                  {formatCoords(snapshot.lat, snapshot.lng, t)}
                </p>
              </>
            ) : (
              <div className="sent-empty">
                <span className="sent-empty-icon" aria-hidden="true">
                  <Icon name="pinOff" size={17} />
                </span>
                <div>
                  <strong>{t('summary.noLocation')}</strong>
                  <p>{t('summary.noLocationHint')}</p>
                </div>
              </div>
            )}
          </section>
        </div>

        <footer className="summary-foot">
          <span className="summary-time mono">
            <Icon name="clock" size={13} />
            {formatClock(receipt.sentAt, locale)}
          </span>
          <button type="button" className="summary-done" onClick={onClose}>
            <Icon name="check" size={14} />
            {t('summary.close')}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
