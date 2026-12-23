import type { DotSize } from './DotSize.ts';

/** Lets a size that is a whole number of dots in exact arithmetic stay whole despite floating point. */
const ROUNDING = 1e-9;

/**
 * How many printer dots a picture of `source` pixels is drawn on inside a `box` of dots: contained, keeping
 * its proportions. A sharp picture (logo, barcode) that grows does so by whole multiples of its pixels, so every
 * pixel becomes the same block of dots and bars keep their widths; shrinking, and any photo, scales freely.
 * Never more than the box, never less than one dot.
 */
export function containedDotSize(source: DotSize, box: DotSize, photo: boolean): DotSize {
  const factor = Math.min(box.width / source.width, box.height / source.height);
  if (!photo && factor >= 1) {
    const whole = Math.floor(factor + ROUNDING);
    return { width: source.width * whole, height: source.height * whole };
  }
  return {
    width: Math.max(1, Math.floor(source.width * factor + ROUNDING)),
    height: Math.max(1, Math.floor(source.height * factor + ROUNDING)),
  };
}
