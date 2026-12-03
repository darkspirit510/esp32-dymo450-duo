import type { DotSize } from './DotSize.ts';

/**
 * How many printer dots an image of `source` pixels is drawn on, for about `heightDots` dots of height,
 * keeping its proportions. A sharp image (logo, barcode) that grows does so by whole multiples of its
 * pixels, so every pixel becomes the same block of dots and bars keep their widths; shrinking, and any
 * photo, scales freely.
 */
export function imageDotSize(source: DotSize, heightDots: number, photo: boolean): DotSize {
  const factor = heightDots / source.height;
  if (!photo && factor >= 1) {
    const whole = Math.floor(factor);
    return { width: source.width * whole, height: source.height * whole };
  }
  const height = Math.max(1, Math.round(heightDots));
  return { width: Math.max(1, Math.round((height * source.width) / source.height)), height };
}
