import type { CalibrationOffset } from '../api/CalibrationOffset.ts';
import type { LanguageCode } from '../i18n/languages.ts';
import { dpiOf } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';

const MM_PER_INCH = 25.4;
/** A Calibration offset is entered and limited in mm: ±3.0 mm, step 0.1. */
export const MAX_OFFSET_MM = 3;
export const OFFSET_STEP_MM = 0.1;

/** Calibration offsets in mm, as the Settings section shows and takes them. */
export interface OffsetMm {
  readonly across: number;
  readonly along: number;
}

function mmToDots(mm: number, media: Media): number {
  // `+ 0` turns −0 into 0, so a zero correction stays a plain zero.
  return Math.round((mm * dpiOf(media)) / MM_PER_INCH) + 0;
}

/** ±3.0 mm in whole dots of the Media's printer: 21 on tape (180 dpi), 35 on paper (300 dpi). */
export function maxOffsetDots(media: Media): number {
  return mmToDots(MAX_OFFSET_MM, media);
}

/** The stored offset plus a correction read off the Test pattern, in whole dots. Tape never moves along. */
export function corrected(stored: CalibrationOffset, correction: OffsetMm, media: Media): CalibrationOffset {
  return {
    across: stored.across + mmToDots(correction.across, media),
    along: media.kind === 'tape' ? 0 : stored.along + mmToDots(correction.along, media),
  };
}

/** A stored offset in mm, to the µm. */
export function offsetMm(offset: CalibrationOffset, media: Media): OffsetMm {
  const toMm = (dots: number) => Math.round((dots * MM_PER_INCH * 1000) / dpiOf(media)) / 1000 + 0;
  return { across: toMm(offset.across), along: toMm(offset.along) };
}

/** "+0.5 mm", "−0,3 mm" or "0.0 mm": one decimal, signed, in the UI language. */
export function formatMm(mm: number, language: LanguageCode): string {
  const number = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  return `${number.format(mm).replace('-', '−')} mm`;
}
