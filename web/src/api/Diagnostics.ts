import type { Job } from './Job.ts';

/** `resetReason`: `esp_reset_reason()` on a fixed list; a later firmware may add names this build doesn't know. */
export const RESET_REASONS = [
  'power-on',
  'software',
  'panic',
  'task-watchdog',
  'brownout',
  'unknown',
  'external',
  'interrupt-watchdog',
  'watchdog',
  'deep-sleep',
  'sdio',
  'usb',
  'jtag',
  'efuse',
  'power-glitch',
  'cpu-lockup',
] as const;

export type ResetReason = (typeof RESET_REASONS)[number];

/** One Job history entry: the job as it ended, and the device uptime when it did. */
export type HistoryJob = Job & { readonly uptimeMs: number };

/** The `GET /api/diagnostics` reply. */
export interface Diagnostics {
  readonly resetReason: string;
  readonly uptimeMs: number;
  /** This boot's code; a new one means the device restarted. */
  readonly bootId: string;
  readonly verbose: boolean;
  /** The last 20 Print jobs, oldest first. */
  readonly jobs: readonly HistoryJob[];
}
