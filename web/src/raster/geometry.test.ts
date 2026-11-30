import { describe, expect, it } from 'vitest';
import { mediaById } from '../media/catalogue.ts';
import { rasterGeometry } from './geometry.ts';

describe('rasterGeometry', () => {
  it('covers the whole tape length, end padding included, across the 64-dot band of 12 mm tape', () => {
    // The 4.00 cm minimum: 283 rows at 180 dpi.
    expect(rasterGeometry(mediaById('tape-12'), { lengthDots: 283 })).toEqual({
      dpi: 180,
      acrossStart: 11,
      width: 64,
      alongStart: 0,
      rows: 283,
    });
  });

  it('follows the tape length the Design asks for', () => {
    expect(rasterGeometry(mediaById('tape-24'), { lengthDots: 23040 })).toMatchObject({ width: 128, rows: 23040 });
  });

  it('covers the imageable area of paper at 300 dpi, whatever the page length', () => {
    // Address: imageable 4.32–235.44 pt along, PostScript y counted from the far end: it starts
    // 252 − 235.44 = 16.56 pt = 69 dots in from the leading edge, 231.12 pt = 963 rows.
    expect(rasterGeometry(mediaById('paper-28x89'), { lengthDots: 1050 })).toEqual({
      dpi: 300,
      acrossStart: 18,
      width: 299,
      alongStart: 69,
      rows: 963,
    });
  });

  it('gives the lever arch label its long imageable area', () => {
    // 4.32–522.72 pt of 539: 539 − 522.72 = 16.28 pt = 68 dots in, 518.4 pt = 2160 rows.
    expect(rasterGeometry(mediaById('paper-59x190'), { lengthDots: 2246 })).toMatchObject({ alongStart: 68, rows: 2160 });
  });
});
