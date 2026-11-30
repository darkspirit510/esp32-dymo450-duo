import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface PrintButtonProps {
  state: WorkbenchState;
}

/**
 * The Print button; while this device's job runs "Printing n of N" with Cancel, then ✓ Printed. Cancel turns
 * into a greyed-out "Cancelling…" at once, since the copy in flight always finishes first.
 */
export function PrintButton({ state }: PrintButtonProps) {
  const t = useI18n();
  const progress = state.progress.value;
  if (state.outcome.value?.kind === 'printed') {
    return (
      <button type="button" class="print printed" disabled>
        {t.t('footer.printed')}
      </button>
    );
  }
  if (progress === null) {
    return (
      <button type="button" class="print" disabled={state.blocker.value !== null || state.locked.value} onClick={() => void state.print()}>
        {state.sending.value ? t.t('footer.sending') : t.t('footer.print')}
      </button>
    );
  }
  return (
    <span class="group print-progress">
      <span class="print printing" aria-live="polite">
        {/* The copy in flight: copies sent so far, plus one. */}
        {t.t('footer.printing', { current: Math.min(progress.copiesSent + 1, progress.copies), copies: progress.copies })}
      </span>
      <button type="button" class="btn" disabled={state.cancelling.value} onClick={() => void state.cancel()}>
        {state.cancelling.value ? t.t('print.cancelling') : t.t('print.cancel')}
      </button>
    </span>
  );
}
