import { CHRONIC_CONDITIONS } from '@sos-bridge/protocol';
import { useI18n } from '../i18n.jsx';

export default function ConditionChips({ value, onChange, disabled }) {
  const { t } = useI18n();

  function toggle(key) {
    onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
  }

  return (
    <div className="condition-chips" role="group" aria-label={t('conditions.label')}>
      {CHRONIC_CONDITIONS.map((condition) => {
        const active = value.includes(condition.key);
        const label = t(`conditions.${condition.key}`);
        return (
          <button
            key={condition.key}
            type="button"
            className={`condition-chip ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            onClick={() => toggle(condition.key)}
            disabled={disabled}
            title={label}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
