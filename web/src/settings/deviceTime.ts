/** The device clock as the latest status poll reported it. */
export type DeviceClock = { readonly time: number | null; readonly uptimeMs: number };

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
];

/**
 * A device timestamp (uptime ms) for display, by the clock rules (spec §15): wall time from the status's
 * per-boot offset, formatted by the browser in its own zone; relative to now ("3 min. ago") while the device
 * has no time source; empty before the first status.
 */
export function deviceTimeText(uptimeMs: number, clock: DeviceClock | null, language: string, options: Intl.DateTimeFormatOptions = {}): string {
  if (clock === null) {
    return '';
  }
  if (clock.time === null) {
    return agoText(Math.max(0, Math.round((clock.uptimeMs - uptimeMs) / 1000)), language);
  }
  const wall = clock.time - clock.uptimeMs + uptimeMs;
  return new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'medium', ...options }).format(wall);
}

/** `seconds` ago in the largest whole unit, in the UI language. */
export function agoText(seconds: number, language: string): string {
  const format = new Intl.RelativeTimeFormat(language, { style: 'short' });
  for (const [unit, size] of UNITS) {
    if (seconds >= size || unit === 'second') {
      return format.format(-Math.floor(seconds / size), unit);
    }
  }
  return format.format(0, 'second');
}

/** An uptime in whole days, hours and minutes. */
export function uptimeParts(uptimeMs: number): { days: number; hours: number; minutes: number } {
  const minutesTotal = Math.floor(uptimeMs / 60_000);
  return { days: Math.floor(minutesTotal / 1440), hours: Math.floor(minutesTotal / 60) % 24, minutes: minutesTotal % 60 };
}
