import type { LogEntry } from './LogEntry.ts';

/** The `GET /api/logs?after=<seq>` reply. */
export interface LogPage {
  readonly bootId: string;
  /** The newest line's `seq`: the `after` for the next read. */
  readonly next: number;
  /** How many lines after `after` were discarded before they were read. */
  readonly dropped: number;
  readonly entries: readonly LogEntry[];
}
