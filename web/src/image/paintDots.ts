import type { DotMask } from './DotMask.ts';

/**
 * RGBA pixels (as in `ImageData`) for a dot mask: black dots in `colour` (`#rrggbb`), white dots
 * transparent, so the tape or paper shows through. The print uses black; the preview uses the ink.
 */
export function paintDots(mask: DotMask, colour: string): Uint8ClampedArray<ArrayBuffer> {
  const red = Number.parseInt(colour.slice(1, 3), 16);
  const green = Number.parseInt(colour.slice(3, 5), 16);
  const blue = Number.parseInt(colour.slice(5, 7), 16);
  const pixels = new Uint8ClampedArray(mask.width * mask.height * 4);
  mask.dots.forEach((dot, i) => {
    if (dot === 1) {
      pixels.set([red, green, blue, 255], i * 4);
    }
  });
  return pixels;
}
