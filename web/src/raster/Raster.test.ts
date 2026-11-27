import { describe, expect, it } from 'vitest';
import { Raster } from './Raster.ts';

/** Builds a raster from strings: one string per row, `#` black, `.` white. */
function fromPicture(picture: readonly string[]): Raster {
  const width = picture[0]?.length ?? 0;
  const raster = Raster.blank(width, picture.length);
  picture.forEach((row, r) => {
    [...row].forEach((dot, d) => {
      if (dot === '#') {
        raster.setBlack(r, d);
      }
    });
  });
  return raster;
}

describe('Raster row packing', () => {
  it('packs row 0 first, bit 7 of each byte the leftmost dot, 1 = black', () => {
    const raster = fromPicture([
      '#.......#......#',
      '.##############.',
    ]);

    expect([...raster.packRows()]).toEqual([0x80, 0x81, 0x7f, 0xfe]);
  });

  it('pads the last byte of a row with white dots', () => {
    // 12 dots per row: 2 bytes, the last 4 bits padding.
    const raster = fromPicture([
      '############',
      '...........#',
    ]);

    expect(raster.bytesPerRow).toBe(2);
    expect([...raster.packRows()]).toEqual([0xff, 0xf0, 0x00, 0x10]);
  });

  it('gives bytesPerRow × rows bytes, all white for a blank raster', () => {
    const raster = Raster.blank(64, 283);

    expect(raster.bytesPerRow).toBe(8);
    expect(raster.packRows()).toEqual(new Uint8Array(8 * 283));
  });

  it('reads back the dots it was given', () => {
    const raster = fromPicture(['#.', '.#']);

    expect(raster.isBlack(0, 0)).toBe(true);
    expect(raster.isBlack(0, 1)).toBe(false);
    expect(raster.isBlack(1, 1)).toBe(true);
  });
});

describe('Raster as PBM', () => {
  it('writes a binary P4 PBM: width = dots per row, height = rows, then the packed rows', () => {
    const raster = fromPicture([
      '#.........',
      '.........#',
      '##########',
    ]);

    const pbm = raster.toPbm();

    const header = new TextEncoder().encode('P4\n10 3\n');
    expect([...pbm.subarray(0, header.length)]).toEqual([...header]);
    expect([...pbm.subarray(header.length)]).toEqual([0x80, 0x00, 0x00, 0x40, 0xff, 0xc0]);
  });
});
