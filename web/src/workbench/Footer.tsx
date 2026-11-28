import { useI18n } from '../i18n/I18nContext.ts';
import { CommitField } from './CommitField.tsx';
import { FitChips } from './FitChips.tsx';
import { PrintBanner } from './PrintBanner.tsx';
import { PrinterStatus } from './PrinterStatus.tsx';
import { MAX_COPIES, MIN_COPIES, type WorkbenchState } from './WorkbenchState.ts';

interface FooterProps {
  state: WorkbenchState;
}

/**
 * Printer status on the left; on the right the summary line (or why Print is blocked) with the
 * amber fit chips, copies −/+ (1–99) and the Print button.
 */
export function Footer({ state }: FooterProps) {
  const t = useI18n();
  const copies = state.copies.value;
  const blocker = state.blocker.value;
  const printError = state.printError.value;
  const progress = state.progress.value;
  const printed = state.outcome.value?.kind === 'printed';
  // Copies and Print stay greyed out from pressing Print until ✓ Printed is gone.
  const locked = state.sending.value || progress !== null || printed;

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

  return (
    <footer class="footer">
      <PrintBanner state={state} />
      <PrinterStatus state={state} />
      <div class="print-box">
        <span class={summary.tone}>{summary.text}</span>
        <FitChips warnings={state.layout.value.warnings} />
        <span class="group">
          <span class="caption">{t.t('footer.copies')}</span>
          <button
            type="button"
            class="btn"
            aria-label={t.t('footer.fewer')}
            disabled={locked || copies <= MIN_COPIES}
            onClick={() => state.setCopies(copies - 1)}
          >
            −
          </button>
          <CommitField
            type="number"
            class="copies"
            label={t.t('footer.copies')}
            min={MIN_COPIES}
            max={MAX_COPIES}
            value={String(copies)}
            disabled={locked}
            onCommit={(text) => state.setCopies(Number(text))}
          />
          <button
            type="button"
            class="btn"
            aria-label={t.t('footer.more')}
            disabled={locked || copies >= MAX_COPIES}
            onClick={() => state.setCopies(copies + 1)}
          >
            +
          </button>
        </span>
        {printed && (
          <button type="button" class="print printed" disabled>
            {t.t('footer.printed')}
          </button>
        )}
        {!printed && progress === null && (
          <button type="button" class="print" disabled={blocker !== null || locked} onClick={() => void state.print()}>
            {state.sending.value ? t.t('footer.sending') : t.t('footer.print')}
          </button>
        )}
        {progress !== null && (
          <span class="group">
            <span class="print printing" aria-live="polite">
              {/* The copy in flight: copies sent so far, plus one. */}
              {t.t('footer.printing', { current: Math.min(progress.copiesSent + 1, progress.copies), copies: progress.copies })}
            </span>
            <button type="button" class="btn" onClick={() => void state.cancel()}>
              {t.t('print.cancel')}
            </button>
          </span>
        )}
      </div>
    </footer>
  );
}
