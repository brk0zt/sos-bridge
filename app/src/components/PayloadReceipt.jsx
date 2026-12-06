import { formatClock } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

export default function PayloadReceipt({
  receipt,
  repeat,
  onToggleRepeat,
  repeatCount,
  maxRepeats,
}) {
  const { t, locale } = useI18n();
  if (!receipt) return null;
  const ciphertextPreview = receipt.envelopeHex.slice(0, 32).match(/.{1,8}/g)?.join(' ');

  return (
    <section className="receipt-card" aria-label={t('receipt.aria')} aria-live="polite">
      <div className="receipt-head">
        <div>
          <span className="field-label">{t('receipt.sealed')}</span>
          <h2 className="receipt-title">{t('receipt.title')}</h2>
        </div>
        <span className="receipt-time mono">
          <span className="receipt-live" aria-hidden="true" />
          {formatClock(receipt.sentAt, locale)}
        </span>
      </div>

      <div className="receipt-stats">
        <div>
          <span>{t('receipt.payload')}</span>
          <strong className="mono">{receipt.payloadBytes} B</strong>
        </div>
        <div>
          <span>{t('receipt.envelope')}</span>
          <strong className="mono">{receipt.envelopeBytes} B</strong>
        </div>
        <div>
          <span>{t('receipt.chunks')}</span>
          <strong className="mono">{receipt.frameCount} × 21 B</strong>
        </div>
        <div>
          <span>{t('receipt.transportId')}</span>
          <strong className="mono">{receipt.packetId}</strong>
        </div>
      </div>

      <div className="cipher-block">
        <span className="field-label">{t('receipt.cipherPreview')}</span>
        <code className="mono cipher-preview">{ciphertextPreview}…</code>
        <p className="sensor-note">{t('receipt.cipherNote', { tag: receipt.tag })}</p>
      </div>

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
