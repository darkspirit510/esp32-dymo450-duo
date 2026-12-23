import { beforeAll, describe, expect, it } from 'vitest';
import { GoldenFile } from '../../tests/GoldenFile.ts';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import type { Design } from '../design/Design.ts';
import { decodeRgba } from '../testing/decodeMatrix.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import { Picture } from '../design/Picture.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import type { LineElement } from '../design/LineElement.ts';
import { followMedia, NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, type TextFormat } from '../design/newDesign.ts';
import type { TextElement } from '../design/TextElement.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { BrowserSettings } from '../persistence/BrowserSettings.ts';
import type { Raster } from '../raster/Raster.ts';
import { rasterize } from '../raster/rasterize.ts';
import { templateById, templateDesign } from '../templates/catalogue.ts';
import { textDesign } from '../testing/textDesign.ts';
import { render } from './render.ts';

/** The v1 text block's formatting: what a golden case changes from the New Design defaults. */
type V1Changes = Parameters<typeof textDesign>[0];

function design(changes: V1Changes): Design {
  return textDesign(changes);
}

const fixed = (cm: number) => ({ tapeLength: { mode: 'fixed', fixedCm: cm } }) as const;

beforeAll(async () => {
  await loadBundledFonts();
});

describe('render', () => {
  it('draws the whole tape length, end padding included, across the printable band', () => {
    const { image } = render(design({ text: 'Test' }), mediaById('tape-12'));

    // The 4.00 cm minimum at 180 dpi, by the 64-dot band of 12 mm tape.
    expect([image.width, image.height]).toEqual([283, 64]);
  });

  it("draws paper over its imageable area at 300 dpi", () => {
    const { image } = render(design({ text: 'Test' }), mediaById('paper-28x89'));

    expect([image.width, image.height]).toEqual([963, 299]);
  });

  it('clips text at the text frame, leaving the end padding and margins white', () => {
    // 72 pt on a fixed 4 cm tape overflows the frame (9.2–30.8 mm = rows 65–218) on both sides.
    const { image } = render(design({ text: 'WWWWWW', fit: 'none', sizePt: 72, ...fixed(4) }), mediaById('tape-12'));

    const raster = rasterize(image);
    const blackRows = Array.from({ length: raster.rows }, (_, row) => row).filter((row) =>
      Array.from({ length: raster.width }, (_, dot) => raster.isBlack(row, dot)).some(Boolean),
    );
    expect(blackRows.length).toBeGreaterThan(100);
    expect(Math.min(...blackRows)).toBeGreaterThanOrEqual(65);
    expect(Math.max(...blackRows)).toBeLessThanOrEqual(218);
  });

  it('draws nothing for empty text', () => {
    const raster = rasterize(render(design({ text: '  ' }), mediaById('tape-12')).image);

    expect(raster.packRows().every((byte) => byte === 0)).toBe(true);
  });
});

/** The rows (positions along the Media) with at least one black dot. */
function blackRows(raster: Raster): number[] {
  return Array.from({ length: raster.rows }, (_, row) => row).filter((row) =>
    Array.from({ length: raster.width }, (_, dot) => raster.isBlack(row, dot)).some(Boolean),
  );
}

/** Rows of pixels: `#` black, `.` white. */
function source(rows: readonly string[]) {
  const width = rows[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * rows.length * 4);
  rows.forEach((row, y) => [...row].forEach((pixel, x) => data.set(pixel === '#' ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * width + x) * 4)));
  return { width, height: rows.length, data };
}

const DOTS_PER_MM_TAPE = 180 / 25.4;

/** An Image of `pixels` in `box`, cut sharp; without pixels an empty slot. */
function image(id: string, box: ImageElement['box'], pixels: readonly string[] | null): ImageElement {
  const slot: ImageElement = { id, kind: 'image', box, locked: false, photo: false };
  return pixels === null ? slot : { ...slot, picture: new Picture(source(pixels)) };
}

/** 12 mm tape's printable band across, in mm. */
const TAPE_BAND = [4.4 * (25.4 / 72), 30 * (25.4 / 72)] as const;

describe('render with Images', () => {
  it('draws the picture on whole dots, contained and centred in its box', () => {
    // A black then a white pixel across the band: each becomes a 64 × 64 dot block, centred in a 30 mm box.
    const box = { x: 20, y: TAPE_BAND[0], w: 30, h: TAPE_BAND[1] - TAPE_BAND[0] };
    const label = render(onTape(image('i', box, ['#.'])), mediaById('tape-12'));
    const raster = rasterize(label.image);
    const start = Math.round(label.layout.images[0]!.picture!.x * DOTS_PER_MM_TAPE);

    expect(start).toBe(Math.round((20 + (30 - 128 / DOTS_PER_MM_TAPE) / 2) * DOTS_PER_MM_TAPE));
    expect(blackRows(raster)).toEqual(Array.from({ length: 64 }, (_, i) => start + i));
    expect(Array.from({ length: 64 }, (_, dot) => raster.isBlack(start, dot)).every(Boolean)).toBe(true);
  });

  it('knocks out what lies below with the white of its picture', () => {
    const cut = line('cut', { x: 20, y: 5, w: 40, h: 1 });
    const white = image('i', { x: 30, y: TAPE_BAND[0], w: 10, h: TAPE_BAND[1] - TAPE_BAND[0] }, ['.']);
    const below = blackRows(rasterize(render(onTape(white, cut), mediaById('tape-12')).image));
    const above = blackRows(rasterize(render(onTape(cut, white), mediaById('tape-12')).image));

    expect(below).toHaveLength(Math.round(40 * DOTS_PER_MM_TAPE));
    // The white picture is a 64 dot square centred in its 10 mm box.
    expect(above).toHaveLength(below.length - 64);
  });

  it('prints nothing for an empty slot', () => {
    const slot = image('i', { x: 20, y: TAPE_BAND[0], w: 30, h: 8 }, null);

    expect(blackRows(rasterize(render(onTape(slot), mediaById('tape-12')).image))).toEqual([]);
  });
});

function line(id: string, box: LineElement['box'], changes: Partial<LineElement> = {}): LineElement {
  return { id, kind: 'line', box, locked: false, orientation: 'horizontal', style: 'solid', ...changes };
}

function text(id: string, box: TextElement['box'], format: Partial<TextFormat>): TextElement {
  return { id, kind: 'text', box, locked: false, ...NEW_TEXT_FORMAT, ...format, autoWidth: false };
}

/** Elements on a fixed 10 cm tape. */
function onTape(...elements: DesignElement[]): Design {
  return { elements, tapeLength: fixed(10).tapeLength };
}

/** The black dots across one row. */
function blackDots(raster: Raster, row: number): number[] {
  return Array.from({ length: raster.width }, (_, dot) => dot).filter((dot) => raster.isBlack(row, dot));
}

// 12 mm tape at 180 dpi: 7.087 dots per mm along; across, the band starts 4.40 pt = 11 dots in, 64 dots wide.
// The raster counts dots from the band's far edge: pixel p across is dot 63 − p.
describe('render with Lines', () => {
  it('draws a solid Line on whole dots along its box, its thickness centred on the box', () => {
    // 20–50 mm = rows 142–353; 0.5 mm = 4 pixels centred on 5.25 mm (pixel 26.2 of the band): 24–27, dots 36–39.
    const raster = rasterize(render(onTape(line('cut', { x: 20, y: 5, w: 30, h: 0.5 })), mediaById('tape-12')).image);

    expect(blackRows(raster)).toEqual(Array.from({ length: 212 }, (_, i) => 142 + i));
    expect(blackDots(raster, 200)).toEqual([36, 37, 38, 39]);
  });

  it('draws a vertical Line across its box', () => {
    // 4 rows centred on 30.25 mm (row 214.4): rows 212–215; 2–8 mm across = pixels 3–45, dots 18–60.
    const raster = rasterize(render(onTape(line('cut', { x: 30, y: 2, w: 0.5, h: 6 }, { orientation: 'vertical' })), mediaById('tape-12')).image);

    expect(blackRows(raster)).toEqual([212, 213, 214, 215]);
    expect(blackDots(raster, 212)).toEqual(Array.from({ length: 43 }, (_, i) => 18 + i));
  });

  it('never draws a Line thinner than 1 dot', () => {
    const raster = rasterize(render(onTape(line('hair', { x: 20, y: 5, w: 30, h: 0.02 })), mediaById('tape-12')).image);

    expect(blackDots(raster, 200)).toHaveLength(1);
  });

  it.each(['dashed', 'dotted'] as const)('leaves gaps in a %s Line, starting with ink at its start', (style) => {
    const raster = rasterize(render(onTape(line('cut', { x: 20, y: 5, w: 30, h: 0.5 }, { style })), mediaById('tape-12')).image);
    const rows = blackRows(raster);

    expect(rows[0]).toBe(142);
    expect(rows.length).toBeGreaterThan(60);
    expect(rows.length).toBeLessThan(160);
  });

  it('dashes are longer than dots', () => {
    const runs = (style: 'dashed' | 'dotted') => {
      const rows = blackRows(rasterize(render(onTape(line('cut', { x: 20, y: 5, w: 30, h: 0.5 }, { style })), mediaById('tape-12')).image));
      return rows.filter((row, i) => rows[i - 1] !== row - 1).length;
    };

    expect(runs('dashed')).toBeLessThan(runs('dotted'));
  });
});

describe('render with inverted Text', () => {
  // The frame of a fixed 10 cm tape: 10.5–89.5 mm = rows 74–634.
  it('fills the whole box black and draws the text white', () => {
    const raster = rasterize(render(design({ text: 'Test', invert: true, ...fixed(10) }), mediaById('tape-12')).image);

    expect(blackRows(raster)[0]).toBe(74);
    expect(blackRows(raster).at(-1)).toBe(633);
    expect(blackDots(raster, 80)).toHaveLength(64);
    const middle = Array.from({ length: 560 }, (_, i) => 74 + i).filter((row) => blackDots(raster, row).length < 64);
    expect(middle.length).toBeGreaterThan(50);
  });

  it('prints nothing for an empty inverted Text', () => {
    const raster = rasterize(render(design({ text: ' ', invert: true }), mediaById('tape-12')).image);

    expect(raster.packRows().every((byte) => byte === 0)).toBe(true);
  });
});

describe('render paints Elements in list order, last on top', () => {
  // A 5 mm Line (the thickest) across 10–90 mm, and inverted Text inside it from 20 to 80 mm (rows 142–566).
  const cut = line('cut', { x: 10, y: 3.5, w: 80, h: 5 });
  const inverted = text('label', { x: 20, y: 4, w: 60, h: 4 }, { text: 'IIII', invert: true });
  const inBox = Array.from({ length: 425 }, (_, i) => 142 + i);
  /** Row 100 (14 mm) crosses only the Line. */
  const lineOnly = (raster: Raster) => blackDots(raster, 100);

  it('lets inverted Text knock out a Line below it', () => {
    const raster = rasterize(render(onTape(cut, inverted), mediaById('tape-12')).image);

    // Inside the box the white text cuts through the Line.
    expect(inBox.some((row) => blackDots(raster, row).length < lineOnly(raster).length)).toBe(true);
  });

  it('draws a Line on top of inverted Text', () => {
    const raster = rasterize(render(onTape(inverted, cut), mediaById('tape-12')).image);

    expect(inBox.every((row) => blackDots(raster, row).join() === lineOnly(raster).join())).toBe(true);
  });

  it('lets a Line show through plain Text on top of it', () => {
    const thin = line('cut', { x: 10, y: 5, w: 80, h: 0.5 });
    const plain = text('label', { x: 20, y: 1.5, w: 60, h: 9 }, { text: 'IIII' });
    const raster = rasterize(render(onTape(thin, plain), mediaById('tape-12')).image);

    expect(Array.from({ length: 566 }, (_, i) => 71 + i).every((row) => raster.isBlack(row, 37))).toBe(true);
  });
});

function qr(id: string, box: BarcodeElement['box'], data: string, changes: Partial<BarcodeElement> = {}): BarcodeElement {
  return { id, kind: 'barcode', box, locked: false, symbology: 'qr', data, options: { errorCorrection: 'M' }, ...changes };
}

/** Elements on the 28 × 89 mm address label. */
function onPaper(...elements: DesignElement[]): Design {
  return { elements, tapeLength: NEW_TAPE_LENGTH };
}

/** The rendered label read by jsQR, composited over white paper and cut black and white as `rasterize` does. */
function scan(label: { readonly image: ImageData }): string | null {
  const { width, height, data } = label.image;
  const rgba = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const onPaper = 255 - (data[i + 3]! / 255) * (255 - data[i]!);
    const value = onPaper < 128 ? 0 : 255;
    rgba.set([value, value, value, 255], i);
  }
  return decodeRgba(rgba, width, height);
}

// Paper is 300 dpi: 11.81 dots per mm; the imageable area starts 5.842 mm along and 1.524 mm across.
describe('render with QR codes', () => {
  it.each(['https://example.com', 'Größe 5 € – ÄÖÜ', 'a'.repeat(152)])('draws a code for %j that scans back', (data) => {
    const label = render(onPaper(qr('q', { x: 20, y: 4, w: 20, h: 20 }, data)), mediaById('paper-28x89'));

    expect(scan(label)).toBe(data);
  });

  it.each(['L', 'Q', 'H'] as const)('draws a code at error correction %s that scans back', (errorCorrection) => {
    const label = render(onPaper(qr('q', { x: 20, y: 4, w: 20, h: 20 }, 'https://example.com', { options: { errorCorrection } })), mediaById('paper-28x89'));

    expect(scan(label)).toBe('https://example.com');
  });

  it('paints its whole square on whole dots, the quiet zone white, knocking out what lies below', () => {
    // A 5 mm Line across 10–80 mm, 6–11 mm across; the code's square spans 20–39.98 mm along.
    const cut = line('cut', { x: 10, y: 6, w: 70, h: 5 });
    const code = qr('q', { x: 20, y: 4, w: 20, h: 20 }, 'https://example.com');
    const below = rasterize(render(onPaper(cut), mediaById('paper-28x89')).image);
    const covered = rasterize(render(onPaper(cut, code), mediaById('paper-28x89')).image);
    // Row 20 mm + 1 module in (7 dots of 236), inside the quiet zone: the Line is gone there.
    const quietRow = Math.round((20 - 5.842) * (300 / 25.4)) + 7;

    expect(blackDots(below, quietRow).length).toBeGreaterThan(50);
    expect(blackDots(covered, quietRow)).toEqual([]);
  });

  it('prints nothing for a QR code without data', () => {
    const raster = rasterize(render(onPaper(qr('q', { x: 20, y: 4, w: 20, h: 20 }, '')), mediaById('paper-28x89')).image);

    expect(raster.packRows().every((byte) => byte === 0)).toBe(true);
  });
});

describe('render with Template Fields', () => {
  const shipping = mediaById('paper-54x101');
  const spools = templateDesign(templateById('paper-54x101-filament-spools')!, shipping, NEW_TAPE_LENGTH);

  it('prints nothing for empty Fields: an untouched Template draws only its Line and prefilled captions', () => {
    const printed = spools.elements.filter((element) => element.kind === 'line' || (element.kind === 'text' && element.text === null));

    const all = rasterize(render(spools, shipping).image).packRows();
    const only = rasterize(render({ ...spools, elements: printed }, shipping).image).packRows();

    expect(all).toEqual(only);
    expect(all.some((byte) => byte !== 0)).toBe(true);
  });

  it('prints untouched captions in the language asked for', () => {
    const english = rasterize(render(spools, shipping).image).packRows();
    const german = rasterize(render(spools, shipping, { language: 'de' }).image).packRows();

    expect(german).not.toEqual(english);
  });
});

/** Dummy text only. Each golden is `rasterize(render(design))` as a binary PBM, compared exactly. */
const GOLDENS: readonly (readonly [name: string, media: string, design: V1Changes])[] = [
  ['tape-12-fit-centre', 'tape-12', { text: 'Test' }],
  ['tape-12-two-lines-centre-block', 'tape-12', { text: 'Nr. 7\nKabel HDMI 2 m', horizontalAlign: 'center-block' }],
  ['tape-24-three-lines-shrink-right', 'tape-24', { text: 'Keller\nRegal 3\nFach 12', fit: 'shrink-to-fit', sizePt: 36, horizontalAlign: 'right' }],
  ['tape-12-fixed-none-left-top', 'tape-12', { text: 'Muster', fit: 'none', horizontalAlign: 'left', verticalAlign: 'top', ...fixed(10) }],
  ['tape-12-fixed-none-right-bottom', 'tape-12', { text: 'Muster', fit: 'none', horizontalAlign: 'right', verticalAlign: 'bottom', ...fixed(10) }],
  ['tape-9-narrow-bold-italic-underline', 'tape-9', { text: 'Werkzeug', font: 'Archivo Narrow', bold: true, italic: true, underline: true }],
  ['tape-19-bold-underline-two-lines', 'tape-19', { text: 'Zeile eins\nZeile zwei', bold: true, underline: true }],
  ['tape-6-italic-umlauts', 'tape-6', { text: 'Größe ÄÖÜ 5 €', italic: true }],
  ['tape-12-none-clipped-top-bottom', 'tape-12', { text: 'Keller', fit: 'none', sizePt: 72 }],
  ['tape-12-fixed-none-clipped-sides', 'tape-12', { text: 'Werkzeugschrank links', fit: 'none', sizePt: 24, ...fixed(4) }],
  ['paper-28x89-address-centre-block', 'paper-28x89', { text: 'Max Mustermann\nMusterstraße 1\n12345 Musterstadt', horizontalAlign: 'center-block' }],
  ['paper-25x54-italic-underline-right-bottom', 'paper-25x54', { text: 'Absender\nMusterweg 2', fit: 'none', sizePt: 14, italic: true, underline: true, horizontalAlign: 'right', verticalAlign: 'bottom' }],
  ['paper-54x101-none-clipped-sides', 'paper-54x101', { text: 'Musterfirma GmbH', fit: 'none', sizePt: 72 }],
  ['paper-59x102-narrow-shrink-left-top', 'paper-59x102', { text: 'Lager 4\nPalette 17', font: 'Archivo Narrow', fit: 'shrink-to-fit', sizePt: 28, horizontalAlign: 'left', verticalAlign: 'top' }],
];

describe('rasterizer goldens', () => {
  it.each(GOLDENS)('%s', async (name, id, changes) => {
    const pbm = rasterize(render(design(changes), mediaById(id)).image).toPbm();

    await new GoldenFile(`web/src/render/goldens/${name}.pbm`).expectBytes(pbm);
  });
});

/** Element Designs with no v1 counterpart, added on purpose through the `goldens` workflow. Dummy text only. */
const ELEMENT_GOLDENS: readonly (readonly [name: string, media: string, design: Design])[] = [
  [
    'paper-28x89-lines',
    'paper-28x89',
    {
      elements: [
        line('solid', { x: 10, y: 6, w: 69, h: 0.5 }),
        line('dashed', { x: 10, y: 12, w: 69, h: 1 }, { style: 'dashed' }),
        line('dotted', { x: 10, y: 18, w: 69, h: 0.3 }, { style: 'dotted' }),
        line('hair', { x: 10, y: 23, w: 69, h: 0.1 }),
        line('vertical', { x: 44, y: 3, w: 2, h: 22 }, { orientation: 'vertical', style: 'dashed' }),
      ],
      tapeLength: NEW_TAPE_LENGTH,
    },
  ],
  ['tape-12-inverted-text', 'tape-12', textDesign({ text: 'Muster', invert: true })],
  ['paper-28x89-qr', 'paper-28x89', onPaper(qr('q', { x: 34.5, y: 4, w: 20, h: 20 }, 'https://example.com'))],
  [
    'paper-54x101-filament-spools',
    'paper-54x101',
    filledTemplate('paper-54x101-filament-spools', {
      'left-link': 'https://example.com/pla',
      'left-material': 'PLA',
      'left-colour': 'Red',
      'left-nozzle': '200–220 °C',
      'left-bed': '60 °C',
      'left-drying': '55 °C · 6 h',
      'left-colour-code': '#C0392B',
      'right-link': 'https://example.com/petg',
      'right-material': 'PETG',
      // Long enough to shrink below its 12 pt.
      'right-colour': 'Translucent Ocean Blue Sample',
      'right-nozzle': '230–250 °C',
      'right-bed': '80 °C',
      'right-drying': '65 °C · 8 h',
    }),
  ],
  [
    'paper-54x101-shipping-label',
    'paper-54x101',
    filledTemplate('paper-54x101-shipping-label', {
      sender: 'Muster GmbH · Musterweg 2 · 12345 Musterstadt',
      name: 'Erika Mustermann',
      street: 'Musterstraße 1',
      town: '12345 Musterstadt',
    }),
  ],
  [
    'paper-59x102-shipping-label',
    'paper-59x102',
    filledTemplate('paper-59x102-shipping-label', {
      sender: 'Jane Doe · 1 Sample Street · Sampletown AB1 2CD',
      // Long enough to shrink below its 26 pt.
      name: 'Sample Company International Ltd',
      street: '1 Sample Street',
      town: 'Sampletown AB1 2CD',
    }),
  ],
  [
    'paper-59x190-lever-arch-spine',
    'paper-59x190',
    filledTemplate('paper-59x190-lever-arch-spine', {
      title: 'Invoices\nSample Ltd',
      subtitle: '2025–2026',
    }),
  ],
  [
    'paper-51x89-business-card',
    'paper-51x89',
    filledTemplate('paper-51x89-business-card', {
      name: 'Erika Mustermann',
      role: 'Projektleitung',
      phone: '+49 30 1234567',
      // Long enough to shrink below its 10 pt.
      email: 'erika.mustermann.projektleitung@example.com',
      link: 'https://www.example.com/team/erika-mustermann',
    }),
  ],
];

/** A Template seeded on its Media with these values by Field key; captions keep their prefill. Dummy values only. */
function filledTemplate(id: string, values: Readonly<Record<string, string>>): Design {
  const template = templateById(id)!;
  const seeded = templateDesign(template, mediaById(template.media!), NEW_TAPE_LENGTH);
  const elements = seeded.elements.map((element): DesignElement => {
    const value = element.field === undefined ? undefined : values[element.field.key];
    if (value === undefined) {
      return element;
    }
    return element.kind === 'barcode' ? { ...element, data: value } : element.kind === 'text' ? { ...element, text: value } : element;
  });
  return { ...seeded, elements };
}

describe('rasterizer goldens for Elements', () => {
  it.each(ELEMENT_GOLDENS)('%s', async (name, id, elementDesign) => {
    const pbm = rasterize(render(elementDesign, mediaById(id)).image).toPbm();

    await new GoldenFile(`web/src/render/goldens/${name}.pbm`).expectBytes(pbm);
  });
});

/** A v1 Draft as the v1 app stored it: every field of the text block, New Design defaults where unchanged. */
function v1Draft(changes: V1Changes): string {
  return JSON.stringify({
    version: 1,
    text: '',
    font: 'Arimo',
    bold: false,
    italic: false,
    underline: false,
    sizePt: 12,
    fit: 'fit',
    horizontalAlign: 'center',
    verticalAlign: 'middle',
    tapeLength: { mode: 'auto', fixedCm: 4 },
    ...changes,
  });
}

/** Restores a stored Draft the way the Workbench does on load, then on the Media it opens on. */
function restored(json: string, id: string): Design {
  const storage = { getItem: () => json } as unknown as Storage;
  return followMedia(new BrowserSettings(() => storage).draft(mediaById('tape-12')).design, mediaById(id));
}

describe('rasterizer goldens through a v1 Draft and its migration', () => {
  it.each(GOLDENS)('%s', async (name, id, changes) => {
    const pbm = rasterize(render(restored(v1Draft(changes), id), mediaById(id)).image).toPbm();

    await new GoldenFile(`web/src/render/goldens/${name}.pbm`).expectBytes(pbm);
  });
});
