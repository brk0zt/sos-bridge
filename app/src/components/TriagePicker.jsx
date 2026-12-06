import { useI18n } from '../i18n.jsx';

const OPTIONS = [
  { value: 'conscious', tone: 'conscious' },
  { value: 'injured', tone: 'injured' },
  { value: 'critical', tone: 'critical' },
];

export default function TriagePicker({ value, onChange, disabled }) {
  const { t } = useI18n();

  return (
    <div className="triage-picker" role="group" aria-label={t('triage.group')}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`triage-option tone-${option.tone} ${value === option.value ? 'is-active' : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          disabled={disabled}
        >
          <span className="triage-option-label">{t(`triage.${option.value}`)}</span>
          <span className="triage-option-hint">{t(`triage.${option.value}Hint`)}</span>
        </button>
      ))}
    </div>
  );
}
