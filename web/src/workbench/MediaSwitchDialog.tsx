import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import { mediaTitle } from './mediaText.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface MediaSwitchDialogProps {
  state: WorkbenchState;
}

/**
 * The Switch-Media confirm: a Design that only fits its own Media is cleared when another is picked, so the
 * switch waits for "Switch and clear"; Cancel or Escape keeps both. Shown while a switch waits.
 */
export function MediaSwitchDialog({ state }: MediaSwitchDialogProps) {
  const t = useI18n();
  const cancel = useRef<HTMLButtonElement>(null);
  const pending = state.mediaSwitch.value;
  useEffect(() => {
    cancel.current?.focus();
  }, [pending !== null]);

  if (pending === null) {
    return null;
  }
  return (
    <div class="modal-layer">
      <div
        class="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="media-switch-title"
        aria-describedby="media-switch-text"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            state.cancelMediaSwitch();
          }
        }}
      >
        <h2 id="media-switch-title">{t.t('mediaSwitch.title', { media: mediaTitle(pending.media, t) })}</h2>
        <p id="media-switch-text">{t.t('mediaSwitch.text', { current: mediaTitle(pending.current, t) })}</p>
        <div class="modal-actions">
          <button type="button" class="btn" ref={cancel} onClick={() => state.cancelMediaSwitch()}>
            {t.t('settings.cancel')}
          </button>
          <button type="button" class="btn danger" onClick={() => state.confirmMediaSwitch()}>
            {t.t('mediaSwitch.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
