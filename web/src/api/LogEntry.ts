/** The ESP_LOG levels E/W/I/D/V. */
export const LOG_LEVELS = ['error', 'warn', 'info', 'debug', 'verbose'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

/** One Device log line, in the firmware's raw English text. */
export interface LogEntry {
  readonly seq: number;
  readonly uptimeMs: number;
  readonly level: string;
  readonly tag: string;
  readonly msg: string;
}
