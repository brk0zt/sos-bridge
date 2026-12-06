import { BLOOD_TYPES, CHRONIC_CONDITIONS } from '@sos-bridge/protocol';
import { useI18n } from '../i18n.jsx';

const TRIAGE_OPTIONS = ['all', 'critical', 'injured', 'conscious'];

export default function FilterBar({ filters, onChange, count }) {
  const { t } = useI18n();

  function update(patch) {
    onChange({ ...filters, ...patch });
  }

  return (
    <section className="filter-bar" aria-label={t('dashboard.filtersAria')}>
      <div className="filter-row">
        <div className="segmented" role="group" aria-label={t('dashboard.filterTriage')}>
          {TRIAGE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={filters.triage === option ? 'is-active' : ''}
              aria-pressed={filters.triage === option}
              onClick={() => update({ triage: option })}
            >
              {option === 'all' ? t('dashboard.allTriage') : t(`triage.${option}`)}
            </button>
          ))}
        </div>
        <span className="result-count mono">{t('dashboard.shown', { count })}</span>
      </div>

      <div className="filter-row filter-row-inputs">
        <label className="field">
          <span>{t('dashboard.blood')}</span>
          <select
            value={filters.bloodType}
            onChange={(event) => update({ bloodType: event.target.value })}
          >
            <option value="">{t('common.any')}</option>
            {BLOOD_TYPES.filter((type) => type !== 'unknown').map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('dashboard.condition')}</span>
          <select
            value={filters.condition}
            onChange={(event) => update({ condition: event.target.value })}
          >
            <option value="">{t('common.any')}</option>
            {CHRONIC_CONDITIONS.map((condition) => (
              <option key={condition.key} value={condition.key}>
                {t(`conditions.${condition.key}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field field-search">
          <span>{t('dashboard.search')}</span>
          <input
            type="search"
            placeholder={t('dashboard.searchPlaceholder')}
            value={filters.search}
            onChange={(event) => update({ search: event.target.value })}
          />
        </label>
      </div>
    </section>
  );
}
