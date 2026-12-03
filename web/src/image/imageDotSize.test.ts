import { describe, expect, it } from 'vitest';
import { imageDotSize } from './imageDotSize.ts';

const source = { width: 10, height: 4 };

describe('imageDotSize', () => {
  it('snaps a sharp image to whole multiples of its pixels when it grows', () => {
    // 13 dots asked: 3 × 4 = 12 is the largest whole multiple that fits.
    expect(imageDotSize(source, 13, false)).toEqual({ width: 30, height: 12 });
  });

  it('keeps a sharp image at its own size when less than twice its height is asked', () => {
    expect(imageDotSize(source, 7.9, false)).toEqual({ width: 10, height: 4 });
  });

  it('scales a sharp image down freely, keeping its proportions', () => {
    expect(imageDotSize({ width: 300, height: 120 }, 40.4, false)).toEqual({ width: 100, height: 40 });
  });

  it('scales a photo to any size, rounded to whole dots', () => {
    expect(imageDotSize(source, 13, true)).toEqual({ width: 33, height: 13 });
  });

  it('never draws less than one dot', () => {
    expect(imageDotSize({ width: 1, height: 100 }, 0.2, true)).toEqual({ width: 1, height: 1 });
  });
});
