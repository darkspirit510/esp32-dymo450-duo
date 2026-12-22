import { describe, expect, it } from 'vitest';
import { MEDIA, mediaById, TAPE_TYPES } from './catalogue.ts';

describe('mediaById', () => {
  it('finds a Media by its slug', () => {
    expect(mediaById('paper-25x54').name.en).toBe('Return address');
  });

  it('throws for a slug the catalogue does not have', () => {
    expect(() => mediaById('tape-36')).toThrow('no Media tape-36');
  });
});

describe('Media catalogue', () => {
  it('lists the 5 tapes and 7 paper sizes in picker order, under their stable slugs', () => {
    expect(MEDIA.map((media) => media.id)).toEqual([
      'tape-6',
      'tape-9',
      'tape-12',
      'tape-19',
      'tape-24',
      'paper-28x89',
      'paper-36x89',
      'paper-25x54',
      'paper-54x101',
      'paper-59x102',
      'paper-59x190',
      'paper-51x89',
    ]);
  });

  it('has unique ids', () => {
    expect(new Set(MEDIA.map((media) => media.id)).size).toBe(MEDIA.length);
  });

  it('names every Media in English and German', () => {
    expect(MEDIA.map((media) => [media.id, media.name.en, media.name.de])).toEqual([
      ['tape-6', '6 mm tape', '6-mm-Band'],
      ['tape-9', '9 mm tape', '9-mm-Band'],
      ['tape-12', '12 mm tape', '12-mm-Band'],
      ['tape-19', '19 mm tape', '19-mm-Band'],
      ['tape-24', '24 mm tape', '24-mm-Band'],
      ['paper-28x89', 'Address', 'Adresse'],
      ['paper-36x89', 'Large address', 'Adresse (groß)'],
      ['paper-25x54', 'Return address', 'Absender'],
      ['paper-54x101', 'Shipping', 'Versand'],
      ['paper-59x102', 'Large shipping', 'Versand (groß)'],
      ['paper-59x190', 'Lever arch', 'Ordnerrücken'],
      ['paper-51x89', 'Appointment card', 'Bestell-/Visitenkarte'],
    ]);
  });

  it('gives each Media the kind its slug names, which picks the printer', () => {
    for (const media of MEDIA) {
      expect(media.id.startsWith(`${media.kind}-`)).toBe(true);
    }
  });

  it('keeps the tape width and display size matching the slug', () => {
    for (const media of MEDIA) {
      if (media.kind === 'tape') {
        expect(media.id).toBe(`tape-${media.widthMm}`);
      } else {
        expect(media.id).toBe(`paper-${media.sizeMm[0]}x${media.sizeMm[1]}`);
      }
    }
  });

  it('keeps the PPD geometry of every entry, with the imageable area inside the page', () => {
    for (const media of MEDIA) {
      const [width, length] = media.ppd.pageSize;
      const [x0, y0, x1, y1] = media.ppd.imageableArea;
      expect(width).toBeGreaterThan(0);
      expect(length).toBeGreaterThan(0);
      expect(x0).toBeGreaterThanOrEqual(0);
      expect(y0).toBeGreaterThanOrEqual(0);
      expect(x1).toBeGreaterThan(x0);
      expect(y1).toBeGreaterThan(y0);
      expect(x1).toBeLessThanOrEqual(width);
      expect(y1).toBeLessThanOrEqual(length);
    }
  });

  it('pins the PPD values of 12 mm tape and the Address label verbatim', () => {
    expect(MEDIA.find((media) => media.id === 'tape-12')?.ppd).toEqual({
      pageSize: [35, 4000],
      imageableArea: [4.4, 30.0, 30.0, 3970.0],
    });
    expect(MEDIA.find((media) => media.id === 'paper-28x89')?.ppd).toEqual({
      pageSize: [79, 252],
      imageableArea: [4.32, 4.32, 76.08, 235.44],
    });
  });

  it('pins the PPD values of the Appointment card (30374, EU S0929100) verbatim', () => {
    expect(MEDIA.find((media) => media.id === 'paper-51x89')?.ppd).toEqual({
      pageSize: [144, 252],
      imageableArea: [8.64, 4.32, 141.12, 225.12],
    });
  });
});

describe('Tape types', () => {
  it('lists all 13 DYMO tape types with their ESC C codes 0 to 12 in order', () => {
    expect(TAPE_TYPES.map((type) => type.escC)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('starts with the default, black on white or clear', () => {
    expect(TAPE_TYPES[0]).toEqual({
      id: 'black-on-white',
      escC: 0,
      name: { en: 'Black on White or Clear', de: 'Schwarz auf Weiß oder Transparent' },
    });
  });

  it('uses unique kebab-case slugs and DYMO names in English and German', () => {
    expect(new Set(TAPE_TYPES.map((type) => type.id)).size).toBe(13);
    for (const type of TAPE_TYPES) {
      expect(type.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(type.name.en).not.toBe('');
      expect(type.name.de).not.toBe('');
    }
    expect(TAPE_TYPES[12]?.name).toEqual({ en: 'Red on White or Clear', de: 'Rot auf Weiß oder Transparent' });
  });
});
