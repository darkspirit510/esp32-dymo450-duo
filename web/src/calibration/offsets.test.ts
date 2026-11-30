import { describe, expect, it } from 'vitest';
import { mediaById } from '../media/catalogue.ts';
import { corrected, formatMm, maxOffsetDots, offsetMm } from './offsets.ts';

describe('calibration offsets', () => {
  it('allows ±3.0 mm: 21 dots on tape, 35 on paper', () => {
    expect(maxOffsetDots(mediaById('tape-12'))).toBe(21);
    expect(maxOffsetDots(mediaById('paper-28x89'))).toBe(35);
  });

  it('adds a correction in mm to the stored dots, rounded to the nearest dot', () => {
    // 0.5 mm at 300 dpi is 5.9 dots; −0.1 mm is −1.18.
    expect(corrected({ across: 7, along: -2 }, { across: 0.5, along: -0.1 }, mediaById('paper-51x89'))).toEqual({ across: 13, along: -3 });
    // 0.1 mm at 180 dpi is 0.71 dots.
    expect(corrected({ across: 0, along: 0 }, { across: 0.1, along: 0 }, mediaById('tape-12'))).toEqual({ across: 1, along: 0 });
  });

  it('never moves tape along', () => {
    expect(corrected({ across: 2, along: 0 }, { across: 0, along: 1.5 }, mediaById('tape-12'))).toEqual({ across: 2, along: 0 });
  });

  it('shows dots in mm of the printer', () => {
    expect(offsetMm({ across: 21, along: 0 }, mediaById('tape-12'))).toEqual({ across: 2.963, along: 0 });
    expect(offsetMm({ across: -6, along: 35 }, mediaById('paper-28x89'))).toEqual({ across: -0.508, along: 2.963 });
  });

  it('formats mm with one decimal and a sign in the UI language', () => {
    expect(formatMm(2.963, 'en')).toBe('+3.0 mm');
    expect(formatMm(-0.508, 'de')).toBe('−0,5 mm');
    expect(formatMm(0, 'en')).toBe('0.0 mm');
  });
});
