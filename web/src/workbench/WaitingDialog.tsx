import { useEffect, useRef } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface WaitingDialogProps {
  state: WorkbenchState;
}

/**
 * The modal shown while a tape job waits for a cassette, on every open device. It has no timeout and
 * closes when the job starts or ends; Cancel discards the waiting job.
 */
export function WaitingDialog({ state }: WaitingDialogProps) {
  const t = useI18n();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    cancel.current?.focus();
    return () => {
      // Print turned into progress while the dialog showed, so its opener is often gone: wait for the
      // footer to settle, then fall back to the Print button.
      setTimeout(() => {
        const target = opener?.isConnected === true ? opener : document.querySelector<HTMLElement>('button.print:not(.printed)');
        target?.focus();
      });
    };
  }, []);

  return (
    <div class="modal-layer">
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="waiting-title"
        aria-describedby="waiting-text"
        onKeyDown={(event) => {
          // Cancel is the dialog's only control, so Tab stays on it.
          if (event.key === 'Tab') {
            event.preventDefault();
          }
        }}
      >
        <h2 id="waiting-title">{t.t('waiting.title')}</h2>
        <p id="waiting-text">{t.t('waiting.text')}</p>
        <div class="modal-actions">
          <button type="button" class="btn" ref={cancel} onClick={() => void state.cancel()}>
            {t.t('print.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
