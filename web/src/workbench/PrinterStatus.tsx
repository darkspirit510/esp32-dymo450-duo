import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

const CONNECTION_TONES = {
  'printer.checking': 'muted',
  'printer.offline': 'error',
  'printer.disconnected': 'error',
  'printer.busy': 'busy',
} as const;

interface PrinterStatusProps {
  state: WorkbenchState;
}

/** The footer's printer status: the printer the selected Media needs, a dot, and its state in words. */
export function PrinterStatus({ state }: PrinterStatusProps) {
  const t = useI18n();
  const printer = state.printer.value;
  const poll = state.poll.value;
  const connection = state.connection.value;
  let tone: 'ok' | 'warn' | 'error' | 'busy' | 'muted';
  let text: string;
  if (connection !== null || poll.kind !== 'ok') {
    tone = CONNECTION_TONES[connection ?? 'printer.checking'];
    text = t.t(connection ?? 'printer.checking');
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
