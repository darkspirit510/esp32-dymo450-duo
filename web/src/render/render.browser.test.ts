import { beforeAll, describe, expect, it } from 'vitest';
import { GoldenFile } from '../../tests/GoldenFile.ts';
import type { Design } from '../design/Design.ts';
import type { DesignImage } from '../design/DesignImage.ts';
import { followMedia } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { BrowserSettings } from '../persistence/BrowserSettings.ts';
import type { Raster } from '../raster/Raster.ts';
import { rasterize } from '../raster/rasterize.ts';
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

/** A docked Image at the start, as tall as the band allows, cut sharp. */
function docked(picture: DesignImage['source']): DesignImage {
  return { source: picture, side: 'left', heightMm: 100, photo: false };
}

describe('render with an Image', () => {
  it('draws the Image on whole dots where the layout places it', () => {
    // Black then white pixel across 12 mm tape: each becomes a 64 × 64 dot block.
    const label = render(design({}), mediaById('tape-12'), { image: docked(source(['#.'])) });
    const raster = rasterize(label.image);
    const start = Math.round(label.layout.image!.x * DOTS_PER_MM_TAPE);

    expect(blackRows(raster)).toEqual(Array.from({ length: 64 }, (_, i) => start + i));
    expect(Array.from({ length: 64 }, (_, dot) => raster.isBlack(start, dot)).every(Boolean)).toBe(true);
  });

  it('clips an Image wider than the frame at the frame', () => {
    const label = render(
      design(fixed(4)),
      mediaById('tape-12'),
      { image: docked(source(['#'.repeat(40)])) },
    );
    const rows = blackRows(rasterize(label.image));

    expect(rows.length).toBeGreaterThan(100);
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(Math.floor(label.layout.contentFrame[0] * DOTS_PER_MM_TAPE));
    expect(Math.max(...rows)).toBeLessThanOrEqual(Math.ceil(label.layout.contentFrame[1] * DOTS_PER_MM_TAPE));
  });

  it('draws the text beside the Image, after the gap', () => {
    const label = render(
      design({ text: 'Test' }),
      mediaById('tape-12'),
      { image: docked(source(['#'])) },
    );
    const rows = blackRows(rasterize(label.image));
    const imageEnd = Math.round((label.layout.image!.x + label.layout.image!.width) * DOTS_PER_MM_TAPE);

    expect(rows.filter((row) => row < imageEnd)).toHaveLength(64);
    expect(rows.filter((row) => row >= imageEnd + Math.floor(2 * DOTS_PER_MM_TAPE)).length).toBeGreaterThan(40);
    expect(rows.filter((row) => row >= imageEnd && row < imageEnd + Math.floor(2 * DOTS_PER_MM_TAPE))).toEqual([]);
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
