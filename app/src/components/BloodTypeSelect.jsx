import { BLOOD_TYPES } from '@sos-bridge/protocol';
import { useI18n } from '../i18n.jsx';

export default function BloodTypeSelect({ value, onChange, disabled }) {
  const { t } = useI18n();

  return (
    <label className="blood-field">
      <span className="field-label">{t('blood.label')}</span>
      <div className="blood-grid" role="group" aria-label={t('blood.label')}>
        {BLOOD_TYPES.filter((type) => type !== 'unknown').map((type) => (
          <button
            key={type}
            type="button"
            className={value === type ? 'is-active' : ''}
            aria-pressed={value === type}
            onClick={() => onChange(value === type ? 'unknown' : type)}
            disabled={disabled}
          >
            {type}
          </button>
        ))}
      </div>
      <span className="field-note">
        {value === 'unknown' ? t('blood.unknown') : t('blood.selected', { type: value })}
      </span>
    </label>
  );
}
