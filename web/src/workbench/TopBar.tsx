import { useI18n } from '../i18n/I18nContext.ts';
import { GearButton } from './GearButton.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TopBarProps {
  state: WorkbenchState;
  onOpenSettings: () => void;
}

/** App name on the left, the settings gear on the far right. */
export function TopBar({ state, onOpenSettings }: TopBarProps) {
  const t = useI18n();
  return (
    <header class="top-bar">
      <h1 class="brand">
        <span class="brand-mark" aria-hidden="true" />
        {t.t('app.name')}
      </h1>
      <GearButton state={state} onOpenSettings={onOpenSettings} />
    </header>
  );
}
