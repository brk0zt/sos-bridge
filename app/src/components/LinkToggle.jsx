import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function LinkToggle({ online, onChange }) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={online}
      className={`link-toggle ${online ? 'is-on' : ''}`}
      onClick={() => onChange(!online)}
    >
      <span className="link-mark" aria-hidden="true">
        <Icon name="satellite" size={18} />
      </span>
      <span className="link-copy">
        <span className="link-title">{t('relay.satelliteLink')}</span>
        <span className="link-state">
          {online ? t('relay.linkOnline') : t('relay.linkOffline')}
        </span>
      </span>
      <span className="switch-track" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
