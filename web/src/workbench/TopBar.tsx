import { useI18n } from '../i18n/I18nContext.ts';
import { Icon } from './Icon.tsx';

interface TopBarProps {
  /** Shows the dot on the gear. */
  updateAvailable: boolean;
  onOpenSettings: () => void;
}

/** App name on the left, the settings gear on the far right. */
export function TopBar({ updateAvailable, onOpenSettings }: TopBarProps) {
  const t = useI18n();
  return (
    <header class="top-bar">
      <h1 class="brand">
        <span class="brand-mark" aria-hidden="true" />
        {t.t('app.name')}
      </h1>
      <button
        type="button"
        class="btn gear"
        aria-label={updateAvailable ? `${t.t('settings.open')} (${t.t('settings.updateAvailable')})` : t.t('settings.open')}
        onClick={onOpenSettings}
      >
        <Icon name="gear" />
        {updateAvailable && <span class="update-dot" aria-hidden="true" />}
      </button>
    </header>
  );
}
