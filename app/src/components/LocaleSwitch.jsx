import { LOCALE_LABELS, SUPPORTED_LOCALES } from '@sos-bridge/i18n';
import { useI18n } from '../i18n.jsx';

/** Compact TR / EN switch shared by the app shell. */
export default function LocaleSwitch() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="locale-switch" role="group" aria-label={t('common.language')}>
      {SUPPORTED_LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          className={locale === code ? 'is-active' : ''}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  );
}
