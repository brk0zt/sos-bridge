import { formatClock } from '@sos-bridge/i18n';
import Icon from './Icon.jsx';
import LocaleSwitch from './LocaleSwitch.jsx';
import { useI18n } from '../i18n.jsx';

const STATUS_KEY = {
  live: 'live',
  connecting: 'connecting',
  reconnecting: 'reconnecting',
};

export default function Header({ status, keyInfo, onReset, resetting, now }) {
  const { t, locale } = useI18n();

  return (
    <header className="header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Icon name="logo" size={26} />
        </div>
        <div>
          <div className="brand-title">
            SOS Bridge <span className="brand-slash">/</span> {t('dashboard.authority')}
          </div>
          <div className="brand-sub">{t('dashboard.brandSub')}</div>
        </div>
      </div>

      <div className="header-right">
        <div className="header-chip" title={t('dashboard.transport')}>
          <span className="chip-label">{t('dashboard.transport')}</span>
          <span className="chip-value">{t('dashboard.transportValue')}</span>
        </div>
        <div className="header-chip" title={t('dashboard.authorityKey')}>
          <span className="chip-label">{t('dashboard.authorityKey')}</span>
          <span className="chip-value mono">{keyInfo?.keyId?.toUpperCase() ?? '—'}</span>
        </div>
        <div className={`live-pill live-${status}`} title={t('dashboard.sseTitle')}>
          <span className="live-dot" />
          {t(`dashboard.${STATUS_KEY[status] ?? 'connecting'}`)}
        </div>
        <div className="clock mono" aria-label={t('dashboard.currentTime')}>
          {formatClock(now, locale)}
        </div>
        <LocaleSwitch />
        <button
          type="button"
          className="ghost-button"
          onClick={onReset}
          disabled={resetting}
          title={t('dashboard.resetTitle')}
        >
          <Icon name="reset" size={14} />
          <span>{resetting ? t('dashboard.clearing') : t('dashboard.reset')}</span>
        </button>
      </div>
    </header>
  );
}
