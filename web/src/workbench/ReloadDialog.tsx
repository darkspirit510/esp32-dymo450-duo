import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import { mediaTitle } from './mediaText.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ReloadDialogProps {
  state: WorkbenchState;
}

/**
 * The reload dialog: the Draft was made for another Media than Last printed Media, so it asks whether to switch to
 * the Draft's Media or start new on the other. There is no Cancel: one of the two has to be chosen.
 */
export function ReloadDialog({ state }: ReloadDialogProps) {
  const t = useI18n();
  const switchButton = useRef<HTMLButtonElement>(null);
  const choice = state.reloadChoice.value;
  useEffect(() => {
    switchButton.current?.focus();
  }, [choice !== null]);

  if (choice === null) {
    return null;
  }
  const draft = mediaTitle(choice.draft, t);
  return (
    <div class="modal-layer">
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="reload-title" aria-describedby="reload-text">
        <h2 id="reload-title">{t.t('reload.title')}</h2>
        <p id="reload-text">{t.t('reload.text', { draft, current: mediaTitle(choice.current, t) })}</p>
        <div class="modal-actions">
          <button type="button" class="btn" onClick={() => state.startNew()}>
            {t.t('reload.startNew')}
          </button>
          <button type="button" class="btn primary" ref={switchButton} onClick={() => state.continueDraft()}>
            {t.t('reload.switch', { draft })}
          </button>
        </div>
      </div>
    </div>
  );
}
