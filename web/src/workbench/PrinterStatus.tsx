import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface PrinterStatusProps {
  state: WorkbenchState;
}

/** The footer's printer status: the printer the selected Media needs, a dot, and its state in words. */
export function PrinterStatus({ state }: PrinterStatusProps) {
  const t = useI18n();
  const printer = state.printer.value;
  const poll = state.poll.value;
  let tone: 'ok' | 'warn' | 'error' | 'busy' | 'muted';
  let text: string;
  if (poll.kind === 'pending') {
    [tone, text] = ['muted', t.t('printer.checking')];
  } else if (poll.kind === 'offline') {
    [tone, text] = ['error', t.t('printer.offline')];
  } else if (!poll.status.connected) {
    [tone, text] = ['error', t.t('printer.disconnected')];
  } else if (poll.status.busy) {
    [tone, text] = ['busy', t.t('printer.busy')];
  } else {
    const printerState = printer === 'tape' ? poll.status.tape.state : poll.status.label.state;
    if (printerState === 'ready') {
      [tone, text] = ['ok', t.t('printer.ready')];
    } else if (printerState === 'not-checked') {
      [tone, text] = ['muted', t.t('printer.checking')];
    } else {
      [tone, text] = ['warn', t.code(printerState)];
    }
  }
  return (
    <div class={`printer-status ${tone}`} role="status">
      <span class="printer-name">{t.t(printer === 'tape' ? 'printer.tape' : 'printer.label')}</span>
      <span class="status-dot" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
