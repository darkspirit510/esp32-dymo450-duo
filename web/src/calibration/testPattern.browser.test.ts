import { beforeAll, describe, expect, it } from 'vitest';
import { GoldenFile } from '../../tests/GoldenFile.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { dpiOf } from '../media/dots.ts';
import type { Raster } from '../raster/Raster.ts';
import { rasterize } from '../raster/rasterize.ts';
import { renderTestPattern } from './testPattern.ts';

beforeAll(async () => {
  await loadBundledFonts();
});

/** Black dots per raster row in `rows`, across dots `dots`. */
function inkIn(raster: Raster, rows: readonly [number, number], dots: readonly [number, number]): number {
  let ink = 0;
  for (let row = rows[0]; row < rows[1]; row++) {
    for (let dot = dots[0]; dot < dots[1]; dot++) {
      if (raster.isBlack(row, dot)) {
        ink++;
      }
    }
  }
  return ink;
}

describe('renderTestPattern', () => {
  it('fills 6 cm of tape across its printable band', () => {
    const { image } = renderTestPattern(mediaById('tape-12'));

    // 60 mm at 180 dpi, by the 64-dot band of 12 mm tape.
    expect([image.width, image.height]).toEqual([425, 64]);
  });

  it("covers paper's imageable area at 300 dpi", () => {
    const { image } = renderTestPattern(mediaById('paper-28x89'));

    expect([image.width, image.height]).toEqual([963, 299]);
  });

  it('keeps the tape end padding blank, so the encoder can move the printer lead to the end', () => {
    const raster = rasterize(renderTestPattern(mediaById('tape-12')).image);

    // 7.9 mm at 180 dpi is 56 rows.
    expect(inkIn(raster, [0, 56], [0, raster.width])).toBe(0);
    expect(inkIn(raster, [raster.rows - 56, raster.rows], [0, raster.width])).toBe(0);
  });

  it('draws the centre line along the middle of the Media', () => {
    const raster = rasterize(renderTestPattern(mediaById('tape-12')).image);

    // 12 mm tape is 35 pt wide, its band 4.4–30 pt: the middle (17.5 pt) is 43.75 dots from the tape edge,
    // 11 into the band, so image row 32.75 from the band's start, and raster dots 30–31 count from its far side.
    const centre = Array.from({ length: raster.rows }, (_, row) => raster.isBlack(row, 30) || raster.isBlack(row, 31));
    expect(centre.filter(Boolean).length).toBeGreaterThan(0.8 * (raster.rows - 2 * 60));
  });

  it('puts the "F↑ +" marker at the leading end on the + side, the higher head dots', () => {
    for (const id of ['tape-12', 'paper-51x89']) {
      const media = mediaById(id);
      const raster = rasterize(renderTestPattern(media).image);
      const firstInk = Array.from({ length: raster.rows }, (_, row) => inkIn(raster, [row, row + 1], [0, raster.width])).findIndex((ink) => ink > 0);
      // The first 8 mm of the pattern, where nothing but the marker and the centre line is drawn.
      const leading: [number, number] = [firstInk, firstInk + Math.round((8 * dpiOf(media)) / 25.4)];
      const third = Math.round(raster.width / 3);

      const plusSide = inkIn(raster, leading, [raster.width - third, raster.width]);
      const otherSide = inkIn(raster, leading, [0, third]);

      expect(plusSide, id).toBeGreaterThan(100);
      expect(otherSide, id).toBe(0);
    }
  });
});

/** Each golden is `rasterize(renderTestPattern(media))` as a binary PBM, compared exactly. */
const GOLDENS = ['tape-6', 'tape-12', 'tape-24', 'paper-28x89', 'paper-51x89'] as const;

describe('test pattern goldens', () => {
  it.each(GOLDENS)('%s', async (id) => {
    const pbm = rasterize(renderTestPattern(mediaById(id)).image).toPbm();

    await new GoldenFile(`web/src/render/goldens/test-pattern-${id}.pbm`).expectBytes(pbm);
  });
});
