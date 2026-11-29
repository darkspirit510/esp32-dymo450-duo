import { useI18n } from '../i18n/I18nContext.ts';
import { Icon } from './Icon.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface GearButtonProps {
  state: WorkbenchState;
  onOpenSettings: () => void;
}

/** The settings gear, with a dot when an update is available. */
export function GearButton({ state, onOpenSettings }: GearButtonProps) {
  const t = useI18n();
  const updateAvailable = state.updateAvailable.value;
  return (
    <button
      type="button"
      class="btn gear"
      aria-label={updateAvailable ? `${t.t('settings.open')} (${t.t('settings.updateAvailable')})` : t.t('settings.open')}
      onClick={onOpenSettings}
    >
      <Icon name="gear" />
      {updateAvailable && <span class="update-dot" aria-hidden="true" />}
    </button>
  );
}
