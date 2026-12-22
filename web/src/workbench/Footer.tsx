import { Copies } from './Copies.tsx';
import { FitChips } from './FitChips.tsx';
import { PrintBanner } from './PrintBanner.tsx';
import { PrintButton } from './PrintButton.tsx';
import { PrinterStatus } from './PrinterStatus.tsx';
import { PrintSummary } from './PrintSummary.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface FooterProps {
  state: WorkbenchState;
}

/**
 * Printer status on the left; on the right the summary line (or why Print is blocked) with the
 * amber fit chips, copies −/+ (1–99) and the Print button.
 */
export function Footer({ state }: FooterProps) {
  return (
    <footer class="footer">
      <PrintBanner state={state} />
      <PrinterStatus state={state} />
      <div class="print-box">
        <PrintSummary state={state} />
        <FitChips warnings={state.layout.value.warnings} onSelect={(warning) => state.selectWarning(warning)} />
        <Copies state={state} />
        <PrintButton state={state} />
      </div>
    </footer>
  );
}
