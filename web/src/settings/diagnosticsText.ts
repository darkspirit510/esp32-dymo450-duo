import { RESET_REASONS, type ResetReason } from '../api/Diagnostics.ts';
import type { JobState } from '../api/Job.ts';
import { LOG_LEVELS, type LogLevel } from '../api/LogEntry.ts';
import type { MessageKey } from '../i18n/Messages.ts';

/** A reset reason's message key; one a later firmware adds reads as unknown until this build names it. */
export function resetReasonKey(reason: string): MessageKey {
  return RESET_REASONS.includes(reason as ResetReason) ? (`reset.${reason as ResetReason}` as const) : 'reset.unknown';
}

/** A log level's message key; an unknown one reads as info. */
export function logLevelKey(level: string): MessageKey {
  return LOG_LEVELS.includes(level as LogLevel) ? (`log.${level as LogLevel}` as const) : 'log.info';
}

export function jobStateKey(state: JobState): MessageKey {
  return `job.${state}`;
}
