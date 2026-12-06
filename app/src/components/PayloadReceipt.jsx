import { formatClock } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

/**
 * Human confirmation shown after an SOS. Deliberately free of wire-format
 * details: a victim needs to know that help was called and that they can repeat
 * it, not how many bytes left the radio.
 */
export default function PayloadReceipt({
  receipt,
  repeat,
  onToggleRepeat,
  repeatCount,
  maxRepeats,
}) {
  const { t, locale } = useI18n();
  if (!receipt) return null;

  const snapshot = receipt.snapshot ?? {};
  const battery = Number.isFinite(snapshot.batteryPct) ? `${Math.round(snapshot.batteryPct)}%` : '—';
  const hasFix = Number.isFinite(snapshot.lat) && Number.isFinite(snapshot.lng);

  return (
    <section className="receipt-card" aria-label={t('receipt.aria')} aria-live="polite">
      <header className="receipt-head">
        <span className="receipt-mark" aria-hidden="true">
          <Icon name="check" size={18} />
        </span>
        <div className="receipt-copy">
          <span className="receipt-eyebrow">{t('receipt.sent')}</span>
          <h2 className="receipt-title">{t('receipt.title')}</h2>
          <p className="receipt-sub">{t('receipt.sub')}</p>
        </div>
        <time className="receipt-time mono">{formatClock(receipt.sentAt, locale)}</time>
      </header>

      <div className="receipt-chips">
        <span>
          <Icon name="medic" size={14} />
          {t(`triage.${snapshot.triage ?? 'injured'}`)}
        </span>
        <span>
          <Icon name={hasFix ? 'pin' : 'pinOff'} size={14} />
          {hasFix ? t('receipt.locationChip') : t('summary.noLocation')}
        </span>
        <span>
          <Icon name="battery" size={14} />
          {battery}
        </span>
      </div>

      <p className="receipt-private">
        <Icon name="lock" size={13} />
        {t('receipt.private')}
      </p>

      <div className="repeat-row">
        <button
          type="button"
          role="switch"
          aria-checked={repeat}
          className={`switch-button ${repeat ? 'is-on' : ''}`}
          onClick={onToggleRepeat}
        >
          <span className="switch-track" aria-hidden="true">
            <span />
          </span>
          <span>{t('receipt.repeat')}</span>
        </button>
        <span className="repeat-note">
          {repeat
            ? t('receipt.repeatOn', { count: repeatCount, max: maxRepeats })
            : t('receipt.repeatOff')}
        </span>
      </div>
    </section>
  );
}
