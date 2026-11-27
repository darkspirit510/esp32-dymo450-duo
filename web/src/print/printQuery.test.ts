import { describe, expect, it } from 'vitest';
import { mediaById, TAPE_TYPES } from '../media/catalogue.ts';
import { printQuery } from './printQuery.ts';

const blackOnWhite = TAPE_TYPES[0];
const whiteOnBlack = TAPE_TYPES[10];

describe('printQuery', () => {
  it("builds the spec's tape example", () => {
    const query = printQuery({
      media: mediaById('tape-12'),
      raster: { bytesPerRow: 8, rows: 283 },
      copies: 2,
      tapeType: blackOnWhite,
    });

    expect(query).toBe('printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0');
  });

  it("sends the Tape type's ESC C code", () => {
    const query = printQuery({ media: mediaById('tape-24'), raster: { bytesPerRow: 16, rows: 500 }, copies: 1, tapeType: whiteOnBlack });

    expect(new URLSearchParams(query).get('tapeType')).toBe('10');
  });

  it('sends paper to the Label printer with the page length in dots and no tape type', () => {
    // Address: 252 pt page = 1050 dots at 300 dpi.
    const query = printQuery({
      media: mediaById('paper-28x89'),
      raster: { bytesPerRow: 38, rows: 963 },
      copies: 1,
      tapeType: blackOnWhite,
    });

    expect(query).toBe('printer=label&bytesPerRow=38&rows=963&copies=1&media=paper-28x89&pageLength=1050');
  });
});
