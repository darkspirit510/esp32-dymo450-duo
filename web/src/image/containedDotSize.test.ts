import { describe, expect, it } from 'vitest';
import { containedDotSize } from './containedDotSize.ts';

const source = { width: 10, height: 4 };

describe('containedDotSize', () => {
  it('snaps a sharp picture to whole multiples of its pixels when it grows, inside the box', () => {
    // 13 dots of height allow 3 × 4 = 12, the largest whole multiple that fits.
    expect(containedDotSize(source, { width: 1000, height: 13 }, false)).toEqual({ width: 30, height: 12 });
  });

  it('is held by the narrower side of the box: a wide picture in a tall box', () => {
    // 45 dots wide allow 4 × 10 = 40, though the height would allow much more.
    expect(containedDotSize(source, { width: 45, height: 100 }, false)).toEqual({ width: 40, height: 16 });
  });

  it('keeps a sharp picture at its own size when less than twice its size fits', () => {
    expect(containedDotSize(source, { width: 100, height: 7.9 }, false)).toEqual({ width: 10, height: 4 });
  });

  it('scales a sharp picture down freely, keeping its proportions, never past the box', () => {
    expect(containedDotSize({ width: 300, height: 120 }, { width: 1000, height: 40.4 }, false)).toEqual({ width: 101, height: 40 });
  });

  it('scales a photo to any size inside the box, rounded down to whole dots', () => {
    expect(containedDotSize(source, { width: 1000, height: 13 }, true)).toEqual({ width: 32, height: 13 });
    expect(containedDotSize(source, { width: 33, height: 1000 }, true)).toEqual({ width: 33, height: 13 });
  });

  it('never draws less than one dot', () => {
    expect(containedDotSize({ width: 1, height: 100 }, { width: 50, height: 0.2 }, true)).toEqual({ width: 1, height: 1 });
  });
});
