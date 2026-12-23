import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import { localName, mediaTitle } from './mediaText.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TemplateApplyDialogProps {
  state: WorkbenchState;
}

/**
 * The Apply confirm: applying a Template replaces everything on a label with content, and on another Media switches
 * to it, so it waits for Apply; Cancel or Escape keeps both. Shown while a Template waits.
 */
export function TemplateApplyDialog({ state }: TemplateApplyDialogProps) {
  const t = useI18n();
  const cancel = useRef<HTMLButtonElement>(null);
  const pending = state.templateApply.value;
  useEffect(() => {
    cancel.current?.focus();
  }, [pending !== null]);

  if (pending === null) {
    return null;
  }
  const switches = pending.media.id !== pending.current.id;
  return (
    <div class="modal-layer">
      <div
        class="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="template-apply-title"
        aria-describedby="template-apply-text"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            state.cancelTemplateApply();
          }
        }}
      >
        <h2 id="template-apply-title">{t.t('templateApply.title', { template: localName(pending.template.name, t) })}</h2>
        <p id="template-apply-text">
          {switches ? t.t('templateApply.textSwitch', { media: mediaTitle(pending.media, t) }) : t.t('templateApply.text')}
        </p>
        <div class="modal-actions">
          <button type="button" class="btn" ref={cancel} onClick={() => state.cancelTemplateApply()}>
            {t.t('settings.cancel')}
          </button>
          <button type="button" class="btn primary" onClick={() => state.confirmTemplateApply()}>
            {t.t('templateApply.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
