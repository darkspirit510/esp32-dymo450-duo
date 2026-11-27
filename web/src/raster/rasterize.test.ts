import { describe, expect, it } from 'vitest';
import { rasterize } from './rasterize.ts';

type Rgba = readonly [number, number, number, number];

const BLACK: Rgba = [0, 0, 0, 255];
const CLEAR: Rgba = [0, 0, 0, 0];

/** An RGBA image in label orientation (x along the Media, y across), one string per pixel row. */
function image(picture: readonly string[], ink: Rgba = BLACK) {
  const width = picture[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * picture.length * 4);
  picture.forEach((line, y) => {
    [...line].forEach((pixel, x) => {
      data.set(pixel === '#' ? ink : CLEAR, (y * width + x) * 4);
    });
  });
  return { width, height: picture.length, data };
}

function rows(raster: ReturnType<typeof rasterize>): string[] {
  return Array.from({ length: raster.rows }, (_, row) =>
    Array.from({ length: raster.width }, (_, dot) => (raster.isBlack(row, dot) ? '#' : '.')).join(''),
  );
}

describe('rasterize', () => {
  it('feeds the label left edge first, its bottom edge leftmost on the head: a quarter turn clockwise', () => {
    // An "L" laid along the label: the upright at the leading edge, the foot along the bottom.
    const raster = rasterize(
      image([
        '#...',
        '#...',
        '####',
      ]),
    );

    expect(raster.width).toBe(3);
    expect(raster.rows).toBe(4);
    expect(rows(raster)).toEqual([
      '###',
      '#..',
      '#..',
      '#..',
    ]);
  });

  it('treats transparent pixels as white paper', () => {
    expect(rows(rasterize(image(['..', '..'])))).toEqual(['..', '..']);
  });

  it.each([
    ['opaque mid-dark grey', [100, 100, 100, 255], true],
    ['opaque light grey', [200, 200, 200, 255], false],
    ['black at 60 % coverage', [0, 0, 0, 153], true],
    ['black at 40 % coverage', [0, 0, 0, 102], false],
    ['opaque white', [255, 255, 255, 255], false],
  ] as const)('prints %s as %s', (_name, ink, black) => {
    expect(rasterize(image(['#'], ink)).isBlack(0, 0)).toBe(black);
  });
});
