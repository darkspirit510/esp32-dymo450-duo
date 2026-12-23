import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface PrintSummaryProps {
  state: WorkbenchState;
}

/** The summary line: "N labels will be printed.", why printing is blocked, or why the last Print was refused. */
export function PrintSummary({ state }: PrintSummaryProps) {
  const t = useI18n();
  const copies = state.copies.value;
  const blocker = state.blocker.value;
  const printError = state.printError.value;
  const progress = state.progress.value;
  const printed = state.outcome.value?.kind === 'printed';

  let summary: { text: string; tone: 'summary' | 'blocked' | 'failed' };
  if (printError !== null) {
    summary = { text: t.t('footer.printFailed', { reason: t.code(printError) }), tone: 'failed' };
  } else if (progress !== null) {
    summary = { text: t.t('footer.summary', { count: progress.copies }), tone: 'summary' };
  } else if (printed) {
    summary = { text: t.t('footer.summary', { count: copies }), tone: 'summary' };
  } else if (blocker !== null) {
    summary = { text: t.t(blocker), tone: 'blocked' };
  } else {
    summary = { text: t.t('footer.summary', { count: copies }), tone: 'summary' };
  }
  if (summary.tone === 'blocked' && blocker === 'footer.qrTooSmall') {
    return (
      <span class="blocked">
        {summary.text} <span class="blocked-detail">{t.t('footer.qrTooSmall.detail')}</span>
      </span>
    );
  }
  return <span class={summary.tone}>{summary.text}</span>;
}
