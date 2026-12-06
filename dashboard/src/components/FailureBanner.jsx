import { hasMessage } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

export default function FailureBanner({ failures }) {
  const { t, locale } = useI18n();
  if (!failures || failures.length === 0) return null;
  const latest = failures[0];
  const key = latest.code ? `errors.${latest.code}` : null;
  const message = key && hasMessage(locale, key) ? t(key) : latest.message;

  return (
    <div className="failure-banner" role="status">
      <span className="failure-icon" aria-hidden="true">!</span>
      <div>
        <strong>
          {failures.length === 1
            ? t('dashboard.rejectedOne')
            : t('dashboard.rejectedMany', { count: failures.length })}
        </strong>
        <span className="mono">
          {latest.code} · {latest.relayId ?? t('dashboard.unknownRelay')} · {message}
        </span>
      </div>
      <span className="failure-tag">{t('dashboard.authFailed')}</span>
    </div>
  );
}
