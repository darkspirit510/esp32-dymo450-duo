import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface PrintBannerProps {
  state: WorkbenchState;
}

/**
 * Inline above the footer on the device that sent the job: the neutral grey Cancelled banner with
 * Dismiss, or the red failure banner with Retry and Dismiss.
 */
export function PrintBanner({ state }: PrintBannerProps) {
  const t = useI18n();
  const outcome = state.outcome.value;
  if (outcome === null || outcome.kind === 'printed') {
    return null;
  }
  const text =
    outcome.kind === 'cancelled'
      ? t.t('banner.cancelled', { sent: outcome.copiesSent, count: outcome.copies })
      : `${t.code(outcome.code)}: ${t.t('banner.notPrinted', { missing: outcome.copies - outcome.copiesSent, count: outcome.copies })}`;
  return (
    <div class={`print-banner ${outcome.kind}`} role="alert">
      <span class="print-banner-text">{text}</span>
      {outcome.kind === 'failed' && outcome.copiesSent < outcome.copies && (
        <button type="button" class="btn" disabled={state.connection.value !== null} onClick={() => void state.retry()}>
          {t.t('banner.retry')}
        </button>
      )}
      <button type="button" class="btn" onClick={() => state.dismiss()}>
        {t.t('banner.dismiss')}
      </button>
    </div>
  );
}
