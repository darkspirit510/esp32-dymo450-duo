import type { LogEntry } from '../api/LogEntry.ts';
import type { LogPage } from '../api/LogPage.ts';

/** The browser keeps at most this many lines of the Device log; older ones count as discarded. */
const MAX_LINES = 2000;

/** The Device log as the Diagnostics view holds it. */
export type LogView = {
  /** `null` until the first page. */
  readonly bootId: string | null;
  /** The `after` for the next read. */
  readonly after: number;
  readonly entries: readonly LogEntry[];
  /** Lines were lost before this view read them: "… earlier lines discarded". */
  readonly discarded: boolean;
};

export const EMPTY_LOG: LogView = { bootId: null, after: 0, entries: [], discarded: false };

/** The view after one more page. A changed `bootId` (the device restarted) clears it and reads from the start. */
export function nextLog(view: LogView, page: LogPage): LogView {
  if (view.bootId !== null && page.bootId !== view.bootId) {
    return { ...EMPTY_LOG, bootId: page.bootId };
  }
  const entries = [...view.entries, ...page.entries];
  return {
    bootId: page.bootId,
    after: page.next,
    entries: entries.slice(-MAX_LINES),
    discarded: view.discarded || page.dropped > 0 || entries.length > MAX_LINES,
  };
}

/** The log as plain text, for Copy log and Download log: raw English firmware text, one line per entry. */
export function logText(entries: readonly LogEntry[], time: (uptimeMs: number) => string): string {
  return entries.map((entry) => `${time(entry.uptimeMs)}  ${entry.level.toUpperCase()}  ${entry.tag}: ${entry.msg}\n`).join('');
}
