import { describe, expect, it } from 'vitest';
import { agoText, deviceTimeText, uptimeParts } from './deviceTime.ts';

const UTC = { timeZone: 'UTC' };

describe('deviceTimeText', () => {
  it('turns an uptime into wall time with the per-boot offset of the latest status', () => {
    const clock = { time: Date.UTC(2026, 10, 29, 12, 0, 0), uptimeMs: 600_000 };

    expect(deviceTimeText(540_000, clock, 'en-GB', UTC)).toBe('29/11/2026, 11:59:00');
    expect(deviceTimeText(540_000, clock, 'de', UTC)).toBe('29.11.26, 11:59:00');
  });

  it('shows the time relative to now while the device has no time source', () => {
    const clock = { time: null, uptimeMs: 600_000 };

    expect(deviceTimeText(420_000, clock, 'en', UTC)).toBe('3 min. ago');
    expect(deviceTimeText(599_000, clock, 'de', UTC)).toBe('vor 1 Sek.');
  });

  it('shows nothing before the first status', () => {
    expect(deviceTimeText(1000, null, 'en', UTC)).toBe('');
  });
});

describe('agoText', () => {
  it('picks the largest whole unit', () => {
    expect(agoText(45, 'en')).toBe('45 sec. ago');
    expect(agoText(120, 'en')).toBe('2 min. ago');
    expect(agoText(7200, 'de')).toBe('vor 2 Std.');
    expect(agoText(3 * 86400, 'en')).toBe('3 days ago');
  });
});

describe('uptimeParts', () => {
  it('splits an uptime into days, hours and minutes', () => {
    expect(uptimeParts(5_400_000)).toEqual({ days: 0, hours: 1, minutes: 30 });
    expect(uptimeParts(2 * 86_400_000 + 3_600_000 + 59_000)).toEqual({ days: 2, hours: 1, minutes: 0 });
  });
});
