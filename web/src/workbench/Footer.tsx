import { useI18n } from '../i18n/I18nContext.ts';
import { FitChips } from './FitChips.tsx';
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
  const sending = state.sending.value;

  let summary: { text: string; tone: 'summary' | 'blocked' | 'failed' };
  if (printError !== null) {
    summary = { text: t.t('footer.printFailed', { reason: t.code(printError) }), tone: 'failed' };
  } else if (blocker !== null) {
    summary = { text: t.t(blocker), tone: 'blocked' };
  } else {
    summary = { text: t.t('footer.summary', { count: copies }), tone: 'summary' };
  }

  return (
    <footer class="footer">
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
            disabled={sending || copies <= MIN_COPIES}
            onClick={() => state.setCopies(copies - 1)}
          >
            −
          </button>
          <input
            type="number"
            class="copies"
            aria-label={t.t('footer.copies')}
            min={MIN_COPIES}
            max={MAX_COPIES}
            value={copies}
            disabled={sending}
            onChange={(event) => {
              state.setCopies(Number(event.currentTarget.value));
              event.currentTarget.value = String(state.copies.value);
            }}
          />
          <button
            type="button"
            class="btn"
            aria-label={t.t('footer.more')}
            disabled={sending || copies >= MAX_COPIES}
            onClick={() => state.setCopies(copies + 1)}
          >
            +
          </button>
        </span>
        <button type="button" class="print" disabled={blocker !== null || sending} onClick={() => void state.print()}>
          {sending ? t.t('footer.sending') : t.t('footer.print')}
        </button>
      </div>
    </footer>
  );
}
