import { describe, expect, it } from 'vitest';
import { RESET_REASONS } from '../api/Diagnostics.ts';
import { LOG_LEVELS } from '../api/LogEntry.ts';
import { LANGUAGES, messagesOf } from '../i18n/languages.ts';
import { logLevelKey, resetReasonKey } from './diagnosticsText.ts';

describe('diagnostics texts', () => {
  for (const { code } of LANGUAGES) {
    it(`has a translation for every reset reason and log level in ${code}`, () => {
      const messages = messagesOf(code);
      for (const reason of RESET_REASONS) {
        expect(messages[resetReasonKey(reason)], reason).toMatch(/\S/);
      }
      for (const level of LOG_LEVELS) {
        expect(messages[logLevelKey(level)], level).toMatch(/\S/);
      }
    });
  }

  it('names a reset reason or level this build does not know as unknown, never raw', () => {
    expect(resetReasonKey('cosmic-ray')).toBe('reset.unknown');
    expect(logLevelKey('trace')).toBe('log.info');
  });

  it('tells the reasons apart in both languages', () => {
    for (const { code } of LANGUAGES) {
      const messages = messagesOf(code);
      expect(new Set(RESET_REASONS.map((reason) => messages[resetReasonKey(reason)])).size).toBe(RESET_REASONS.length);
    }
  });
});
