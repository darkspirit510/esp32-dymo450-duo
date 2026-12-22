import { describe, expect, it } from 'vitest';
import { MEDIA } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import { textDesign } from '../testing/textDesign.ts';
import type { Design } from './Design.ts';
import type { DesignElement } from './DesignElement.ts';
import type { DesignImage } from './DesignImage.ts';
import { FitModel } from './FitModel.ts';
import type { Layout } from './Layout.ts';
import type { LineElement } from './LineElement.ts';
import { NEW_TEXT_FORMAT, type TextFormat } from './newDesign.ts';
import type { TextElement } from './TextElement.ts';
import type { TextLayout } from './TextLayout.ts';
import type { TextMeasure } from './TextMeasure.ts';

/** Every character is 0.5 em wide; ascent 0.9 em, descent 0.2 em. */
const fakeMeasure: TextMeasure = {
  measure: (line) => ({ widthEm: line.length * 0.5, ascentEm: 0.9, descentEm: 0.2 }),
};

const fitModel = new FitModel(fakeMeasure);

/** The first Text's layout (the single Text these tests lay out) with the label-level layout on top. */
const model = {
  layout: (design: Design, media: Media, image: DesignImage | null = null): Omit<Layout, 'lines'> & TextLayout => {
    const layout = fitModel.layout(design, media, image);
    const text = layout.texts[0]!;
    // `lines` is the Text's lines here, not the Design's Line Elements.
    return { ...text, ...layout, lines: text.lines };
  },
};

/** The kinds of warning a layout gives, in chip order. */
function kinds(layout: Pick<Layout, 'warnings'>): string[] {
  return layout.warnings.map((warning) => warning.kind);
}

function media(id: Media['id']): Media {
  const found = MEDIA.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`no Media ${id}`);
  }
  return found;
}

function design(changes: Parameters<typeof textDesign>[0] = {}): Design {
  return textDesign({ text: 'Test', ...changes });
}

const fixed = (cm: number) => ({ tapeLength: { mode: 'fixed', fixedCm: cm } }) as const;

// Expected values are worked by hand from the spec rules and the PPD points
// (1 pt = 25.4 / 72 mm). 12 mm tape: band 4.40–30.00 pt = 9.031 mm.
describe('FitModel on Auto length tape', () => {
  it('fits one line to the band height of 12 mm tape: 25.6 pt / 1.15 = 22.3 pt', () => {
    const layout = model.layout(design({ text: 'Test' }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(22.3);
    expect(layout.band[0]).toBeCloseTo(1.552, 3);
    expect(layout.band[1]).toBeCloseTo(10.583, 3);
  });

  it('keeps short text on the 4.00 cm minimum length', () => {
    const layout = model.layout(design({ text: 'Test' }), media('tape-12'));

    expect(layout.length).toBe(40);
    expect(layout.lengthDots).toBe(283);
  });

  it('grows the tape to widest line + 2 × 2.6 mm margin + 2 × 7.9 mm end padding', () => {
    // 14 characters = 7 em at 7.853 mm = 54.972 mm, plus 21.0 mm.
    const layout = model.layout(design({ text: 'Test Test Test' }), media('tape-12'));

    expect(layout.length).toBeCloseTo(75.972, 3);
    expect(layout.frame[0]).toBeCloseTo(10.5, 6);
    expect(layout.frame[1]).toBeCloseTo(75.972 - 10.5, 3);
  });
});

describe('FitModel line box', () => {
  it('makes a block of n lines n × 1.15 em tall, so two lines fit at half the size', () => {
    const layout = model.layout(design({ text: 'Test\nZeile zwei' }), media('tape-12'));

    // 25.6 pt / 2.3 = 11.13 pt
    expect(layout.drawnSizePt).toBe(11.1);
    expect(layout.lineHeight).toBeCloseTo(1.15 * layout.sizeMm, 9);
    expect(layout.blockHeight).toBeCloseTo(9.031, 3);
    expect(layout.lines.map((line) => line.text)).toEqual(['Test', 'Zeile zwei']);
    expect(layout.lines[1]!.baseline - layout.lines[0]!.baseline).toBeCloseTo(layout.lineHeight, 9);
  });

  it('never wraps: a long line stays one line', () => {
    const layout = model.layout(design({ text: 'a'.repeat(200), fit: 'none' }), media('paper-28x89'));

    expect(layout.lines).toHaveLength(1);
  });
});

describe('FitModel text fit modes', () => {
  it('None draws the chosen size, even when it clips', () => {
    const layout = model.layout(design({ fit: 'none', sizePt: 72 }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(72);
    expect(layout.clipped).toEqual({ vertical: true, horizontal: false });
    expect(kinds(layout)).toContain('text-clipped');
  });

  it('Shrink to fit keeps the chosen size while it fits', () => {
    const layout = model.layout(design({ fit: 'shrink-to-fit', sizePt: 12 }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(12);
  });

  it('Shrink to fit makes a size that does not fit smaller', () => {
    const layout = model.layout(design({ fit: 'shrink-to-fit', sizePt: 36 }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(22.3);
    expect(kinds(layout)).toEqual([]);
  });

  it('Fit fills only the height on Auto length, however long the text', () => {
    const layout = model.layout(design({ text: 'x'.repeat(100) }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(22.3);
  });
});

describe('FitModel on Fixed length tape', () => {
  it('clamps a typed 2 cm to the 4.00 cm minimum', () => {
    expect(model.layout(design(fixed(2)), media('tape-12')).length).toBe(40);
  });

  it('clamps a typed 400 cm to the 325.12 cm maximum', () => {
    const layout = model.layout(design(fixed(400)), media('tape-12'));

    expect(layout.length).toBe(3251.2);
    expect(layout.lengthDots).toBe(23040);
  });

  it('keeps the end padding, so the frame is the length minus 2 × 10.5 mm', () => {
    const layout = model.layout(design(fixed(10)), media('tape-12'));

    expect(layout.length).toBe(100);
    expect(layout.frame[0]).toBeCloseTo(10.5, 9);
    expect(layout.frame[1]).toBeCloseTo(89.5, 9);
  });

  it('Fit shrinks long text to the frame width', () => {
    // 20 characters = 10 em into a 19.0 mm frame: 1.9 mm = 5.39 pt
    const layout = model.layout(design({ text: 'Werkzeugschrank link', ...fixed(4) }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(5.4);
    expect(layout.clipped.horizontal).toBe(false);
  });

  it('None clips long text at the sides', () => {
    const layout = model.layout(design({ text: 'Werkzeugschrank link', fit: 'none', ...fixed(4) }), media('tape-12'));

    expect(layout.clipped).toEqual({ vertical: false, horizontal: true });
    expect(kinds(layout)).toContain('text-clipped');
  });
});

describe('FitModel at the 325.12 cm maximum', () => {
  it('stops the tape growing and None clips the rest', () => {
    // 300 characters at 72 pt = 3810 mm, more than fits.
    const layout = model.layout(design({ text: 'x'.repeat(300), fit: 'none', sizePt: 72 }), media('tape-24'));

    expect(layout.length).toBe(3251.2);
    expect(layout.drawnSizePt).toBe(72);
    expect(layout.clipped.horizontal).toBe(true);
    expect(kinds(layout)).toEqual(['text-clipped', 'tape-maximum']);
  });

  it('Fit makes the text smaller to fit the maximum length', () => {
    // 250 em into 3230.2 mm: 12.921 mm = 36.62 pt, below the 44.5 pt that fills 24 mm tape.
    const layout = model.layout(design({ text: 'x'.repeat(500) }), media('tape-24'));

    expect(layout.length).toBe(3251.2);
    expect(layout.drawnSizePt).toBe(36.6);
    expect(layout.clipped).toEqual({ vertical: false, horizontal: false });
    expect(kinds(layout)).toEqual(['tape-maximum']);
  });

  it('Shrink to fit makes the text smaller too', () => {
    const layout = model.layout(design({ text: 'x'.repeat(500), fit: 'shrink-to-fit', sizePt: 72 }), media('tape-24'));

    expect(layout.drawnSizePt).toBe(36.6);
  });
});

describe('FitModel on paper', () => {
  it('uses the page length and limits Fit by the frame width', () => {
    // Address: imageable 4.32–235.44 pt, PostScript y from the far end, so 5.842 mm blank at the leading
    // edge and 1.524 mm at the far end. The frame keeps 5.842 + 2.6 mm at both: 8.442–80.458 mm (72.016 mm).
    // 16 characters = 8 em: 9.002 mm = 25.52 pt, below the 62.4 pt that fills the band height.
    const layout = model.layout(design({ text: 'Musterfirma GmbH' }), media('paper-28x89'));

    expect(layout.length).toBeCloseTo(88.9, 9);
    expect(layout.lengthDots).toBe(1050);
    expect(layout.frame[0]).toBeCloseTo(8.442, 3);
    expect(layout.frame[1]).toBeCloseTo(80.458, 3);
    expect(layout.drawnSizePt).toBe(25.5);
  });

  it('centres the frame on the label, keeping the larger unprintable end at both ends', () => {
    // Appointment card: 26.88 pt = 9.483 mm can't print at the leading edge, 4.32 pt = 1.524 mm at the far end.
    const layout = model.layout(design({ text: 'Test' }), media('paper-51x89'));

    expect(layout.frame[0]).toBeCloseTo(9.483 + 2.6, 3);
    expect(layout.frame[1]).toBeCloseTo(88.9 - 9.483 - 2.6, 3);
  });

  it('ignores the tape length setting', () => {
    const auto = model.layout(design({}), media('paper-28x89'));
    const fixedLength = model.layout(design(fixed(100)), media('paper-28x89'));

    expect(fixedLength.length).toBe(auto.length);
  });

  it('None clips a line longer than the frame', () => {
    const layout = model.layout(design({ text: 'a'.repeat(60), fit: 'none' }), media('paper-28x89'));

    expect(layout.clipped.horizontal).toBe(true);
  });
});

describe('FitModel switching Media', () => {
  const noneAt24 = design({ text: 'Keller', fit: 'none', sizePt: 24 });

  it('None keeps its size on every Media and may clip', () => {
    expect(model.layout(noneAt24, media('tape-24')).clipped.vertical).toBe(false);

    const narrow = model.layout(noneAt24, media('tape-6'));
    expect(narrow.drawnSizePt).toBe(24);
    expect(narrow.clipped.vertical).toBe(true);
  });

  it('Fit re-fits to each band: 6 mm tape 14.4 pt / 1.15 = 12.5 pt, 24 mm tape 51.2 pt / 1.15 = 44.5 pt', () => {
    const fitted = design({ text: 'Keller' });

    expect(model.layout(fitted, media('tape-6')).drawnSizePt).toBe(12.5);
    expect(model.layout(fitted, media('tape-24')).drawnSizePt).toBe(44.5);
  });

  it('lays out the same Design on paper after tape', () => {
    const fitted = design({ text: 'Keller' });

    expect(model.layout(fitted, media('tape-12')).lines[0]?.text).toBe('Keller');
    expect(model.layout(fitted, media('paper-54x101')).lines[0]?.text).toBe('Keller');
  });
});

describe('FitModel alignment', () => {
  // "A" on 12 mm tape, Fit: 0.5 em at 7.853 mm = 3.927 mm wide, on the 40 mm minimum (frame 10.5–29.5 mm).
  it.each([
    ['left', 10.5],
    ['center', 18.037],
    ['right', 25.573],
  ] as const)('%s moves short text within the spare length of the 4 cm minimum', (horizontalAlign, x) => {
    const layout = model.layout(design({ text: 'A', horizontalAlign }), media('tape-12'));

    expect(layout.lines[0]!.x).toBeCloseTo(x, 3);
  });

  // Two lines on a fixed 10 cm tape (frame 10.5–89.5 mm), Fit: 3.927 mm. Widths 9.816 and 27.486 mm.
  const uneven = { text: 'Nr. 7\nKabel HDMI 2 m', ...fixed(10) };

  it('Centre centres each line', () => {
    const [first, second] = model.layout(design({ ...uneven, horizontalAlign: 'center' }), media('tape-12')).lines;

    expect(first!.x).toBeCloseTo(45.092, 3);
    expect(second!.x).toBeCloseTo(36.257, 3);
  });

  it('Centre block centres the widest line and left-aligns the others with it', () => {
    const [first, second] = model.layout(design({ ...uneven, horizontalAlign: 'center-block' }), media('tape-12')).lines;

    expect(first!.x).toBeCloseTo(36.257, 3);
    expect(second!.x).toBeCloseTo(36.257, 3);
  });

  // 12 pt in the 12 mm band (1.552–10.583 mm): line box 4.868 mm.
  it.each([
    ['top', 1.552],
    ['middle', 3.634],
    ['bottom', 5.715],
  ] as const)('%s places the block in the band', (verticalAlign, top) => {
    const layout = model.layout(design({ fit: 'none', verticalAlign }), media('tape-12'));

    expect(layout.blockTop).toBeCloseTo(top, 3);
  });

  it('centres ascent and descent in the line box to place the baseline', () => {
    // top 3.634 + (4.868 - 1.1 em × 4.233) / 2 + 0.9 em × 4.233
    const layout = model.layout(design({ fit: 'none' }), media('tape-12'));

    expect(layout.lines[0]!.baseline).toBeCloseTo(7.549, 3);
  });
});

describe('FitModel warnings', () => {
  it('gives none for text that fits', () => {
    expect(kinds(model.layout(design({}), media('tape-12')))).toEqual([]);
  });

  it.each([
    ['tape, regular', 'tape-12', false, 8.5, true],
    ['tape, regular', 'tape-12', false, 9, false],
    ['tape, bold', 'tape-12', true, 5.5, true],
    ['tape, bold', 'tape-12', true, 6, false],
    ['paper', 'paper-28x89', false, 5, true],
    ['paper', 'paper-28x89', false, 5.5, false],
  ] as const)('small text on %s (%s) at %s pt warns: %s', (_case, id, bold, sizePt, warns) => {
    const layout = model.layout(design({ fit: 'none', bold, sizePt }), media(id));

    expect(kinds(layout).includes('small-text')).toBe(warns);
  });

  it('judges small text by the drawn size, not the chosen one', () => {
    const layout = model.layout(design({ text: 'Werkzeugschrank link', sizePt: 12, ...fixed(4) }), media('tape-12'));

    expect(kinds(layout)).toEqual(['small-text']);
  });
});

describe('FitModel with awkward input', () => {
  it('places the baseline by the font, not by an empty first line', () => {
    // A canvas reports no ascent for an empty string.
    const canvasLike = new FitModel({
      measure: (line, font) => (line === '' ? { widthEm: 0, ascentEm: 0, descentEm: 0 } : fakeMeasure.measure(line, font)),
    });

    const withBlankFirst = canvasLike.layout(design({ text: '\nKeller', fit: 'none' }), media('tape-24'));
    const reference = model.layout(design({ text: '\nKeller', fit: 'none' }), media('tape-24'));

    expect(withBlankFirst.texts[0]!.lines[1]!.baseline).toBeCloseTo(reference.lines[1]!.baseline, 9);
  });

  it('treats a Fixed length that is not a number as the minimum', () => {
    const layout = model.layout(design(fixed(Number.NaN)), media('tape-12'));

    expect(layout.length).toBe(40);
    expect(layout.lengthDots).toBe(283);
  });

  it('gives no maximum warning when a Fixed length is only clamped to it', () => {
    expect(kinds(model.layout(design(fixed(400)), media('tape-12')))).toEqual([]);
  });
});

describe('FitModel with empty text', () => {
  it.each(['', '   ', ' \n\t'])('treats %j as nothing to print', (text) => {
    const layout = model.layout(design({ text }), media('tape-12'));

    expect(layout.empty).toBe(true);
    expect(layout.lines).toEqual([]);
    expect(kinds(layout)).toEqual([]);
    expect(layout.length).toBe(40);
  });

  it('does not grow the tape for whitespace', () => {
    expect(model.layout(design({ text: ' '.repeat(500) }), media('tape-12')).length).toBe(40);
  });
});

/** A 10 × 4 pixel image, as uploaded; its pixels don't matter to the layout. */
const SOURCE = { width: 10, height: 4, data: new Uint8ClampedArray(10 * 4 * 4) };

function image(changes: Partial<DesignImage> = {}): DesignImage {
  return { source: SOURCE, side: 'left', heightMm: 100, photo: false, ...changes };
}

// 12 mm tape is 64 dots across at 180 dpi. The full band takes the 10 × 4 image 16 times:
// 160 × 64 dots = 22.578 × 9.031 mm.
describe('FitModel with an image', () => {
  it('docks the image at the start and grows Auto length tape by its width and the 2 mm gap', () => {
    // 'Test' fits the band at 7.853 mm: 2 em = 15.706 mm.
    const layout = model.layout(design(), media('tape-12'), image());

    expect(layout.image).toMatchObject({ widthDots: 160, heightDots: 64 });
    expect(layout.image!.x).toBeCloseTo(10.5, 6);
    expect(layout.image!.width).toBeCloseTo(22.578, 3);
    expect(layout.image!.height).toBeCloseTo(9.031, 3);
    expect(layout.length).toBeCloseTo(15.706 + 22.578 + 2 + 21, 3);
    expect(layout.frame[0]).toBeCloseTo(10.5 + 22.578 + 2, 3);
    expect(layout.frame[1]).toBeCloseTo(layout.length - 10.5, 6);
    expect(layout.contentFrame[0]).toBeCloseTo(10.5, 6);
  });

  it('docks the image at the end, the text keeping the start', () => {
    const layout = model.layout(design(), media('tape-12'), image({ side: 'right' }));

    expect(layout.frame[0]).toBeCloseTo(10.5, 6);
    expect(layout.frame[1]).toBeCloseTo(10.5 + 15.706, 3);
    expect(layout.image!.x).toBeCloseTo(10.5 + 15.706 + 2, 3);
  });

  it('prints an image without text, centred and without the gap', () => {
    const layout = model.layout(design({ text: ' ' }), media('tape-12'), image());

    expect(layout.empty).toBe(false);
    expect(layout.lines).toEqual([]);
    expect(layout.length).toBeCloseTo(22.578 + 21, 3);
    expect(layout.image!.x).toBeCloseTo(10.5, 6);
  });

  it('centres an image without text on a Fixed length', () => {
    const layout = model.layout(design({ text: '', ...fixed(10) }), media('tape-12'), image());

    expect(layout.image!.x).toBeCloseTo(10.5 + (79 - 22.578) / 2, 3);
  });

  it('never draws the image taller than the band', () => {
    expect(model.layout(design(), media('tape-12'), image({ heightMm: 50 })).image!.heightDots).toBe(64);
  });

  it('snaps a sharp image to whole multiples of its pixels, and scales a photo freely', () => {
    // 6 mm = 42.5 dots: a sharp image takes 10 × 4 = 40, a photo 43.
    expect(model.layout(design(), media('tape-12'), image({ heightMm: 6 })).image).toMatchObject({ widthDots: 100, heightDots: 40 });
    expect(model.layout(design(), media('tape-12'), image({ heightMm: 6, photo: true })).image).toMatchObject({ widthDots: 108, heightDots: 43 });
  });

  it('places a smaller image across the band by the vertical alignment', () => {
    const top = model.layout(design({ verticalAlign: 'top' }), media('tape-12'), image({ heightMm: 6 }));
    const middle = model.layout(design(), media('tape-12'), image({ heightMm: 6 }));
    const bottom = model.layout(design({ verticalAlign: 'bottom' }), media('tape-12'), image({ heightMm: 6 }));
    const height = (40 * 25.4) / 180;

    expect(top.image!.y).toBeCloseTo(top.band[0], 9);
    expect(middle.image!.y).toBeCloseTo(top.band[0] + (9.031 - height) / 2, 3);
    expect(bottom.image!.y).toBeCloseTo(top.band[1] - height, 9);
  });

  it('fits the text into the frame the image leaves on paper', () => {
    // 10 mm = 118.1 dots at 300 dpi: 29 × 4 = 116 dots high, 290 wide = 24.553 mm.
    // The text frame is 34.995–80.458 mm: 45.463 mm for 8 em.
    const layout = model.layout(design({ text: 'Musterfirma GmbH' }), media('paper-28x89'), image({ heightMm: 10 }));

    expect(layout.image!.width).toBeCloseTo(24.553, 3);
    expect(layout.frame[0]).toBeCloseTo(34.995, 3);
    expect(layout.contentFrame).toEqual([expect.closeTo(8.442, 3), expect.closeTo(80.458, 3)]);
    expect(layout.sizeMm).toBeCloseTo(45.463 / 8, 3);
    expect(kinds(layout)).toEqual([]);
  });

  it('clips an image wider than the frame without a warning of its own, and the text that has no room left', () => {
    // A 40 × 4 image across 12 mm tape is 90.3 mm wide, more than the 19 mm frame of 4 cm tape.
    const wide = { width: 40, height: 4, data: new Uint8ClampedArray(40 * 4 * 4) };
    const layout = model.layout(design(fixed(4)), media('tape-12'), image({ source: wide }));

    expect(layout.image!.clipped).toBe(true);
    expect(kinds(layout)).toEqual(['text-clipped']);
  });

  it('has no image without one', () => {
    const layout = model.layout(design({}), media('tape-12'));

    expect(layout.image).toBeNull();
    expect(layout.contentFrame).toEqual(layout.frame);
  });
});

describe('FitModel content extent', () => {
  it('spans the image and the text as drawn, past the frame where they overflow', () => {
    // 'a' × 200 at 12 pt (4.233 mm, 0.5 em each) is 423.3 mm, centred on the 72.016 mm frame.
    const layout = model.layout(design({ text: 'a'.repeat(200), fit: 'none' }), media('paper-28x89'));

    expect(layout.extent[0]).toBeCloseTo(44.45 - 211.667, 2);
    expect(layout.extent[1]).toBeCloseTo(44.45 + 211.667, 2);
  });

  it('is the image alone when there is no text', () => {
    const layout = model.layout(design({ text: '' }), media('tape-12'), image());

    expect(layout.extent[0]).toBeCloseTo(layout.image!.x, 9);
    expect(layout.extent[1]).toBeCloseTo(layout.image!.x + layout.image!.width, 9);
  });
});

function text(id: string, box: TextElement['box'], format: Partial<TextFormat> = {}): TextElement {
  return { id, kind: 'text', box, locked: false, ...NEW_TEXT_FORMAT, ...format, autoWidth: false };
}

describe('FitModel with a list of Elements', () => {
  it('fits a Text with a box inside that box, width and height', () => {
    // 'Keller' = 3 em; a 20 × 6 mm box: the height allows 6 / 1.15 = 5.217 mm, the width 6.667 mm.
    const layout = fitModel.layout(
      { elements: [text('name', { x: 30, y: 5, w: 20, h: 6 }, { text: 'Keller', horizontalAlign: 'left', verticalAlign: 'top' })], tapeLength: fixed(10).tapeLength },
      media('paper-28x89'),
    );
    const [name] = layout.texts;

    expect(name).toMatchObject({ id: 'name', frame: [30, 50], band: [5, 11], blockTop: 5 });
    expect(name!.sizeMm).toBeCloseTo(5.217, 3);
    expect(name!.lines[0]!.x).toBe(30);
  });

  it('clips a Text at its box with None', () => {
    const layout = fitModel.layout(
      { elements: [text('tiny', { x: 30, y: 5, w: 4, h: 1 }, { text: 'Keller', fit: 'none' })], tapeLength: fixed(10).tapeLength },
      media('paper-28x89'),
    );

    expect(layout.texts[0]!.clipped).toEqual({ vertical: true, horizontal: true });
    expect(kinds(layout)).toEqual(['text-clipped']);
  });

  it('lays out every Text in list order, the frame-following one in the text frame', () => {
    const layout = fitModel.layout(
      { elements: [text('frame', null, { text: 'Test' }), text('boxed', { x: 30, y: 5, w: 20, h: 6 }, { text: '  ' })], tapeLength: fixed(10).tapeLength },
      media('paper-28x89'),
    );

    expect(layout.texts.map((laidOut) => laidOut.id)).toEqual(['frame', 'boxed']);
    expect(layout.texts[0]!.frame).toEqual([expect.closeTo(8.442, 3), expect.closeTo(80.458, 3)]);
    expect(layout.texts[1]!.empty).toBe(true);
    expect(layout.empty).toBe(false);
  });

  it('has nothing to print without a Text', () => {
    const layout = fitModel.layout({ elements: [], tapeLength: fixed(10).tapeLength }, media('tape-12'));

    expect(layout).toMatchObject({ empty: true, texts: [], length: 100, warnings: [] });
  });
});

function line(id: string, box: LineElement['box'], changes: Partial<LineElement> = {}): LineElement {
  return { id, kind: 'line', box, locked: false, orientation: 'horizontal', style: 'solid', ...changes };
}

function elements(...list: DesignElement[]): Design {
  return { elements: list, tapeLength: fixed(10).tapeLength };
}

describe('FitModel with Lines', () => {
  it('draws a horizontal Line along its box, the short side its thickness', () => {
    const layout = fitModel.layout(elements(line('cut', { x: 20, y: 5, w: 30, h: 0.5 }, { style: 'dashed' })), media('paper-28x89'));

    expect(layout.lines).toEqual([{ id: 'cut', x: 20, y: 5, w: 30, h: 0.5, orientation: 'horizontal', style: 'dashed', dash: [2, 1] }]);
  });

  it.each([
    // [Default] a dash is 3 × the thickness but at least 2 mm, its gap 2 × but at least 1 mm.
    ['dashed', 0.5, [2, 1]],
    ['dashed', 1, [3, 2]],
    // A dot is as long as the Line is thick, its gap as long but at least 0.35 mm.
    ['dotted', 0.2, [0.2, 0.35]],
    ['dotted', 1, [1, 1]],
    ['solid', 1, null],
  ] as const)('gives a %s Line %s mm thick the dash pattern %j along it', (style, thickness, dash) => {
    const layout = fitModel.layout(elements(line('cut', { x: 20, y: 5, w: 30, h: thickness }, { style })), media('paper-28x89'));

    expect(layout.lines[0]!.dash).toEqual(dash);
  });

  it('draws a vertical Line across its box', () => {
    const layout = fitModel.layout(elements(line('cut', { x: 40, y: 2, w: 1, h: 20 }, { orientation: 'vertical' })), media('paper-28x89'));

    expect(layout.lines[0]).toMatchObject({ x: 40, y: 2, w: 1, h: 20, orientation: 'vertical' });
  });

  it('keeps the thickness within 0.1–5 mm, centred on the box', () => {
    const thin = fitModel.layout(elements(line('thin', { x: 20, y: 5, w: 30, h: 0.02 })), media('paper-28x89'));
    const thick = fitModel.layout(elements(line('thick', { x: 20, y: 5, w: 30, h: 8 })), media('paper-28x89'));

    expect(thin.lines[0]!.h).toBeCloseTo(0.1, 9);
    expect(thin.lines[0]!.y).toBeCloseTo(4.96, 9);
    expect(thick.lines[0]!.h).toBeCloseTo(5, 9);
    expect(thick.lines[0]!.y).toBeCloseTo(6.5, 9);
  });

  it('reaches the extent to a Line past the end of the label', () => {
    const layout = fitModel.layout(elements(text('t', null, { text: 'Test' }), line('long', { x: 60, y: 10, w: 50, h: 0.5 })), media('paper-28x89'));

    expect(layout.extent[1]).toBe(110);
  });

  it('never draws a Line thinner than 1 dot: 0.141 mm at 180 dpi', () => {
    const layout = fitModel.layout(elements(line('thin', { x: 20, y: 2, w: 0.1, h: 8 }, { orientation: 'vertical' })), media('tape-12'));

    expect(layout.lines[0]!.w).toBeCloseTo(25.4 / 180, 9);
    expect(layout.lines[0]!.x).toBeCloseTo(20.05 - 25.4 / 360, 9);
  });
});

describe('FitModel: nothing to print', () => {
  it('prints a Line on its own, even beside an empty Text', () => {
    const layout = fitModel.layout(elements(text('empty', null, { text: '  ' }), line('cut', { x: 10, y: 10, w: 30, h: 0.5 })), media('paper-28x89'));

    expect(layout.empty).toBe(false);
  });

  it('has nothing to print when every Element lies wholly outside the Printable area', () => {
    const layout = fitModel.layout(
      elements(line('beyond', { x: 100, y: 10, w: 30, h: 0.5 }), text('below', { x: 10, y: 30, w: 20, h: 5 }, { text: 'Keller' })),
      media('paper-28x89'),
    );

    expect(layout.empty).toBe(true);
  });

  it('prints a Text that is only partly outside', () => {
    const layout = fitModel.layout(elements(text('below', { x: 10, y: 25, w: 20, h: 5 }, { text: 'Keller' })), media('paper-28x89'));

    expect(layout.empty).toBe(false);
  });
});

describe('FitModel warnings name their Elements', () => {
  it('names every clipped Text in list order', () => {
    const layout = fitModel.layout(
      elements(
        text('a', { x: 30, y: 5, w: 4, h: 1 }, { text: 'Keller', fit: 'none' }),
        text('fits', { x: 30, y: 10, w: 40, h: 10 }, { text: 'Ok' }),
        text('b', { x: 50, y: 5, w: 4, h: 1 }, { text: 'Keller', fit: 'none' }),
      ),
      media('paper-28x89'),
    );

    expect(layout.warnings).toEqual([{ kind: 'text-clipped', elements: ['a', 'b'] }]);
  });

  it('names the Text that is too small', () => {
    const layout = fitModel.layout(elements(text('tiny', { x: 30, y: 5, w: 40, h: 10 }, { text: 'Keller', fit: 'none', sizePt: 5 })), media('paper-28x89'));

    expect(layout.warnings).toEqual([{ kind: 'small-text', elements: ['tiny'] }]);
  });

  it('names the frame-following Text when the tape is at its maximum length', () => {
    const layout = fitModel.layout(textDesign({ text: 'x'.repeat(500) }), media('tape-24'));

    expect(layout.warnings).toEqual([{ kind: 'tape-maximum', elements: ['e1'] }]);
  });

  it('warns about an Element partly or wholly outside the Printable area', () => {
    // Address: printable 5.842–87.376 mm along, 1.524–26.839 mm across.
    const layout = fitModel.layout(
      elements(
        line('inside', { x: 10, y: 10, w: 30, h: 0.5 }),
        line('past-end', { x: 70, y: 10, w: 30, h: 0.5 }),
        text('below', { x: 10, y: 26, w: 20, h: 5 }, { text: 'Keller' }),
        line('beyond', { x: 100, y: 10, w: 30, h: 0.5 }),
      ),
      media('paper-28x89'),
    );

    expect(layout.warnings).toEqual([{ kind: 'outside', elements: ['past-end', 'below', 'beyond'] }]);
  });

  it('keeps an Element on the Printable area edge inside', () => {
    const layout = fitModel.layout(elements(line('edge', { x: 0, y: 1.552, w: 100, h: 0.5 })), media('tape-12'));

    expect(layout.warnings).toEqual([]);
  });

  it('lists the chips in the spec order: clipped, too small, outside, maximum', () => {
    const layout = fitModel.layout(
      elements(
        line('out', { x: 100, y: 10, w: 30, h: 0.5 }),
        text('tiny', { x: 30, y: 5, w: 40, h: 10 }, { text: 'Keller', fit: 'none', sizePt: 5 }),
        text('clipped', { x: 30, y: 5, w: 4, h: 1 }, { text: 'Keller', fit: 'none' }),
      ),
      media('paper-28x89'),
    );

    expect(kinds(layout)).toEqual(['text-clipped', 'small-text', 'outside']);
  });
});

describe('FitModel Printable area and inset guide', () => {
  it('on tape is the printable band across and the whole tape length along', () => {
    const layout = fitModel.layout(design(fixed(10)), media('tape-12'));

    expect(layout.printableArea).toEqual({ x: 0, y: expect.closeTo(1.552, 3), w: 100, h: expect.closeTo(9.031, 3) });
  });

  it('on paper is the imageable area', () => {
    // Address: 4.32–76.08 pt across (1.524–26.839 mm), 5.842–87.376 mm along.
    const layout = fitModel.layout(design(), media('paper-28x89'));

    expect(layout.printableArea).toEqual({
      x: expect.closeTo(5.842, 3),
      y: expect.closeTo(1.524, 3),
      w: expect.closeTo(81.534, 3),
      h: expect.closeTo(25.315, 3),
    });
  });

  it('puts the guide 2.6 mm inside the text frame ends, across the whole band', () => {
    const tape = fitModel.layout(design(fixed(10)), media('tape-12'));
    const paper = fitModel.layout(design(), media('paper-28x89'));

    expect(tape.guide).toEqual({ x: expect.closeTo(10.5, 9), y: expect.closeTo(1.552, 3), w: expect.closeTo(79, 9), h: expect.closeTo(9.031, 3) });
    expect(paper.guide).toEqual({ x: expect.closeTo(8.442, 3), y: expect.closeTo(1.524, 3), w: expect.closeTo(72.016, 3), h: expect.closeTo(25.315, 3) });
  });
});
