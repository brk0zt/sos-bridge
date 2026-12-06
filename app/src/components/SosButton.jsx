import { useI18n } from '../i18n.jsx';

export default function SosButton({ onClick, disabled, sending, triageLabel }) {
  const { t } = useI18n();

  return (
    <div className="sos-wrap">
      <button
        type="button"
        className={`sos-button ${sending ? 'is-sending' : ''}`}
        onClick={onClick}
        disabled={disabled || sending}
        aria-label={t('victim.sosAria')}
      >
        <span className="sos-ring sos-ring-1" aria-hidden="true" />
        <span className="sos-ring sos-ring-2" aria-hidden="true" />
        <span className="sos-core">
          <span className="sos-text">SOS</span>
          <span className="sos-sub">
            {sending ? t('victim.sealing') : t('victim.tapToBroadcast')}
          </span>
        </span>
      </button>
      <p className="sos-caption">
        {t('victim.sosCaptionPrefix')} <strong>{triageLabel}</strong> {t('victim.sosCaptionSuffix')}
      </p>
    </div>
  );
}
