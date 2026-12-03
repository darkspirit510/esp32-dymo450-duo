import { useI18n } from '../i18n/I18nContext.ts';
import { Copies } from '../workbench/Copies.tsx';
import { PrintBanner } from '../workbench/PrintBanner.tsx';
import { PrintButton } from '../workbench/PrintButton.tsx';
import { PrinterStatus } from '../workbench/PrinterStatus.tsx';
import { PrintSummary } from '../workbench/PrintSummary.tsx';
import type { WorkbenchState } from '../workbench/WorkbenchState.ts';
import type { PhoneUi, SheetKind } from './PhoneUi.ts';

interface PhoneFootProps {
  state: WorkbenchState;
  ui: PhoneUi;
  shown: SheetKind | null;
}

/**
 * The status line (printer pill and summary, with the print banner above it) and the bottom bar:
 * Format, Image and Tape tabs, copies −/+ and a wide Print, which turns into progress, Cancel and ✓.
 */
export function PhoneFoot({ state, ui, shown }: PhoneFootProps) {
  const t = useI18n();
  const tab = (kind: SheetKind, glyph: string, label: string) => (
    <button type="button" class="tab" aria-pressed={shown === kind} onClick={() => ui.toggle(kind)}>
      <span class="tab-glyph" aria-hidden="true">
        {glyph}
      </span>
      {label}
    </button>
  );
  return (
    <footer class="phone-foot">
      <PrintBanner state={state} />
      <div class="status-line">
        <PrinterStatus state={state} />
        <PrintSummary state={state} />
      </div>
      <div class="bottom-bar">
        {tab('format', 'Aa', t.t('toolbar.label'))}
        {tab('image', '▣', t.t('image.label'))}
        {state.media.value.kind === 'tape' && tab('tape', '▭', t.t('media.tape'))}
        <Copies state={state} />
        <PrintButton state={state} />
      </div>
    </footer>
  );
}
