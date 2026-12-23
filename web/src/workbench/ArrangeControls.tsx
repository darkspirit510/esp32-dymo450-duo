import { useI18n } from '../i18n/I18nContext.ts';
import { Icon } from './Icon.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ArrangeControlsProps {
  state: WorkbenchState;
}

/**
 * The arrange group, right-aligned: To front · To back · Duplicate · padlock · Delete. All are disabled with
 * nothing selected; on a Locked Element all but the padlock are.
 */
export function ArrangeControls({ state }: ArrangeControlsProps) {
  const t = useI18n();
  const selected = state.selectedElement.value;
  const locked = selected?.locked === true;
  const off = selected === null || locked;
  const lockLabel = t.t(locked ? 'arrange.unlock' : 'arrange.lock');
  return (
    <span class="arrange segmented" role="group" aria-label={t.t('arrange.label')}>
      <button type="button" class="btn" title={t.t('arrange.toFront')} aria-label={t.t('arrange.toFront')} disabled={off} onClick={() => state.toFront()}>
        <Icon name="to-front" />
      </button>
      <button type="button" class="btn" title={t.t('arrange.toBack')} aria-label={t.t('arrange.toBack')} disabled={off} onClick={() => state.toBack()}>
        <Icon name="to-back" />
      </button>
      <button type="button" class="btn" title={t.t('arrange.duplicate')} aria-label={t.t('arrange.duplicate')} disabled={off} onClick={() => state.duplicate()}>
        <Icon name="duplicate" />
      </button>
      <button
        type="button"
        class="btn"
        title={lockLabel}
        aria-label={lockLabel}
        aria-pressed={locked}
        disabled={selected === null}
        onClick={() => state.toggleLock()}
      >
        <Icon name={locked ? 'lock' : 'unlock'} />
      </button>
      <button type="button" class="btn" title={t.t('arrange.delete')} aria-label={t.t('arrange.delete')} disabled={off} onClick={() => state.deleteSelected()}>
        <Icon name="delete" />
      </button>
    </span>
  );
}
