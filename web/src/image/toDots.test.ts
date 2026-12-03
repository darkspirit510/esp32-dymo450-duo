import { describe, expect, it } from 'vitest';
import type { RgbaImage } from '../raster/rasterize.ts';
import { toDots } from './toDots.ts';

/** An image from rows of characters: `#` black, `.` white, `o` transparent, `g` mid grey (127). */
function image(rows: readonly string[]): RgbaImage {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * height * 4);
  rows.forEach((row, y) => {
    [...row].forEach((pixel, x) => {
      const i = (y * width + x) * 4;
      const grey = pixel === '#' ? 0 : pixel === 'g' ? 127 : 255;
      data.set([grey, grey, grey, pixel === 'o' ? 0 : 255], i);
    });
  });
  return { width, height, data };
}

function picture(dots: { width: number; height: number; isBlack: (x: number, y: number) => boolean }): string[] {
  return Array.from({ length: dots.height }, (_, y) =>
    Array.from({ length: dots.width }, (_, x) => (dots.isBlack(x, y) ? '#' : '.')).join(''),
  );
}

describe('toDots', () => {
  it('grows a sharp image by whole dots, so bars keep crisp edges', () => {
    const dots = toDots(image(['#.', '.#']), 4, 4, false);

    expect(picture(dots)).toEqual(['##..', '##..', '..##', '..##']);
  });

  it('prints transparent pixels as white', () => {
    const dots = toDots(image(['#o']), 2, 1, false);

    expect(picture(dots)).toEqual(['#.']);
  });

  it('prints pixels darker than half grey black', () => {
    const dots = toDots(image(['g']), 1, 1, false);

    expect(picture(dots)).toEqual(['#']);
  });

  it('averages the pixels a dot covers when it shrinks', () => {
    // Each dot covers a 2 × 2 block: three black of four is dark, one of four is light.
    const dots = toDots(image(['##..', '#..#', '....', '.#..']), 2, 2, false);

    expect(picture(dots)).toEqual(['#.', '..']);
  });

  it('dithers a photo, so mid grey prints about half the dots black', () => {
    const dots = toDots(image(Array.from({ length: 20 }, () => 'g'.repeat(20))), 20, 20, true);

    const black = picture(dots).join('').split('').filter((dot) => dot === '#').length;
    expect(black).toBeGreaterThan(180);
    expect(black).toBeLessThan(220);
  });

  it('keeps black and white of a photo pure', () => {
    const dots = toDots(image(['##..', '##..']), 4, 2, true);

    expect(picture(dots)).toEqual(['##..', '##..']);
  });
});
