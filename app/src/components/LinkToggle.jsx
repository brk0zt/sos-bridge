import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function LinkToggle({ online, onChange }) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={online}
      aria-label={`${t('relay.satelliteLink')} — ${online ? t('relay.linkOnline') : t('relay.linkOffline')}`}
      className={`link-toggle ${online ? 'is-on' : ''}`}
      onClick={() => onChange(!online)}
    >
      <span className="link-mark" aria-hidden="true">
        <Icon name="satellite" size={18} />
      </span>
      <span className="switch-track" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
