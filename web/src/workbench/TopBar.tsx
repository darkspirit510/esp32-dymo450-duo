import { useI18n } from '../i18n/I18nContext.ts';
import { GearButton } from './GearButton.tsx';
import { Icon } from './Icon.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TopBarProps {
  state: WorkbenchState;
  onOpenSettings: () => void;
}

/** App name on the left; Undo / Redo and the settings gear on the right. */
export function TopBar({ state, onOpenSettings }: TopBarProps) {
  const t = useI18n();
  return (
    <header class="top-bar">
      <h1 class="brand">
        <span class="brand-mark" aria-hidden="true" />
        {t.t('app.name')}
      </h1>
      <span class="history segmented">
        <button type="button" class="btn" title={t.t('topbar.undo')} aria-label={t.t('topbar.undo')} disabled={!state.canUndo.value} onClick={() => state.undo()}>
          <Icon name="undo" />
        </button>
        <button type="button" class="btn" title={t.t('topbar.redo')} aria-label={t.t('topbar.redo')} disabled={!state.canRedo.value} onClick={() => state.redo()}>
          <Icon name="redo" />
        </button>
      </span>
      <GearButton state={state} onOpenSettings={onOpenSettings} />
    </header>
  );
}
