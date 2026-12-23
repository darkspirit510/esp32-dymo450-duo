import { describe, expect, it } from 'vitest';
import { MEDIA } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import { textDesign } from '../testing/textDesign.ts';
import type { BarcodeElement } from './BarcodeElement.ts';
import type { Box } from './Box.ts';
import type { Design } from './Design.ts';
import type { DesignElement } from './DesignElement.ts';
import { FitModel } from './FitModel.ts';
import type { ImageElement } from './ImageElement.ts';
import type { Layout } from './Layout.ts';
import type { LineElement } from './LineElement.ts';
import { NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, type TextFormat } from './newDesign.ts';
import { templateById, templateDesign } from '../templates/catalogue.ts';
import { Picture } from './Picture.ts';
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
  layout: (design: Design, media: Media): Omit<Layout, 'lines'> & TextLayout => {
    const layout = fitModel.layout(design, media);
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

/** A 10 × 4 pixel picture, as uploaded; its pixels don't matter to the layout. */
const PICTURE = new Picture({ width: 10, height: 4, data: new Uint8ClampedArray(10 * 4 * 4) });

/** An Image Element in `box` holding the picture. */
function imageElement(box: Box, changes: Partial<ImageElement> = {}): ImageElement {
  return { ...emptySlot(box), picture: PICTURE, ...changes };
}

/** An Image Element in `box` without a picture. */
function emptySlot(box: Box): ImageElement {
  return { id: 'img', kind: 'image', box, locked: false, photo: false };
}

/** The Text of `design()` with these Elements on top. */
function withElements(...elements: DesignElement[]): Design {
  const text = design();
  return { ...text, elements: [...text.elements, ...elements] };
}

// 12 mm tape is 64 dots across at 180 dpi (one dot 0.1411 mm): its band, 1.552–10.583 mm, takes the 10 × 4
// picture 16 times: 160 × 64 dots = 22.578 × 9.031 mm.
describe('FitModel with Images', () => {
  // Exactly the band, not 9.031 mm rounded, which is just under 64 dots.
  const [BAND_TOP, bandEnd] = fitModel.layout(design(), media('tape-12')).band;
  const BAND = bandEnd - BAND_TOP;

  it('draws the picture contained and centred in its box, a sharp one by whole multiples of its pixels', () => {
    const layout = fitModel.layout(withElements(imageElement({ x: 20, y: BAND_TOP, w: 30, h: BAND })), media('tape-12'));
    const image = layout.images[0]!;

    expect(image).toMatchObject({ id: 'img', x: 20, w: 30 });
    expect(image.picture).toMatchObject({ widthDots: 160, heightDots: 64 });
    expect(image.picture!.x).toBeCloseTo(20 + (30 - 22.578) / 2, 3);
    expect(image.picture!.y).toBeCloseTo(BAND_TOP, 3);
    expect(image.picture!.width).toBeCloseTo(22.578, 3);
  });

  it('is held by the narrower side of its box, centred across', () => {
    // 11.3 mm is 80.07 dots: 8 times the picture, 80 × 32 dots = 4.516 mm tall.
    const layout = fitModel.layout(withElements(imageElement({ x: 20, y: BAND_TOP, w: 11.3, h: BAND })), media('tape-12'));
    const picture = layout.images[0]!.picture!;

    expect(picture).toMatchObject({ widthDots: 80, heightDots: 32 });
    expect(picture.y).toBeCloseTo(BAND_TOP + (BAND - 4.516) / 2, 3);
  });

  it('scales a photo freely to fill its box', () => {
    // 6 mm is 42.52 dots: a sharp picture takes 10 × 4 = 40 dots of height, a photo 42.
    const box = { x: 20, y: BAND_TOP, w: 100, h: 6 };
    const sharp = fitModel.layout(withElements(imageElement(box)), media('tape-12'));
    const photo = fitModel.layout(withElements(imageElement(box, { photo: true })), media('tape-12'));

    expect(sharp.images[0]!.picture).toMatchObject({ widthDots: 100, heightDots: 40 });
    expect(photo.images[0]!.picture).toMatchObject({ widthDots: 106, heightDots: 42 });
  });

  it('prints an Image without text', () => {
    const layout = fitModel.layout({ ...design({ text: '' }), elements: [imageElement({ x: 20, y: BAND_TOP, w: 30, h: BAND })] }, media('tape-12'));

    expect(layout.empty).toBe(false);
  });

  it('prints nothing for an empty slot, though it has a box', () => {
    const slot = emptySlot({ x: 20, y: BAND_TOP, w: 30, h: BAND });
    const layout = fitModel.layout({ ...design({ text: '' }), elements: [slot] }, media('tape-12'));

    expect(layout.images[0]).toMatchObject({ id: 'img', x: 20, y: BAND_TOP, w: 30, h: BAND, picture: null });
    expect(layout.empty).toBe(true);
  });

  it('leaves the text frame to the frame-following Text, even under an Image on top', () => {
    const text = design({ text: 'Musterfirma GmbH' });
    const plain = model.layout(text, media('paper-28x89'));
    const covered = model.layout({ ...text, elements: [...text.elements, imageElement({ x: 30, y: 5, w: 20, h: 8 })] }, media('paper-28x89'));

    expect(covered.frame).toEqual(plain.frame);
    expect(covered.sizeMm).toBe(plain.sizeMm);
  });

  it('grows Auto length tape to the right edge of the right-most Element plus the 2.6 mm margin and 7.9 mm end padding', () => {
    const plain = model.layout(design(), media('tape-12'));
    const layout = model.layout(withElements(imageElement({ x: 50, y: BAND_TOP, w: 30, h: BAND })), media('tape-12'));

    expect(layout.length).toBeCloseTo(80 + 10.5, 9);
    // The frame-following Text keeps the frame its own text gives it.
    expect(layout.frame).toEqual(plain.frame);
    expect(kinds(layout)).toEqual([]);
  });

  it('keeps a Fixed length, an Image past it lying outside', () => {
    const layout = model.layout(withElements(imageElement({ x: 50, y: BAND_TOP, w: 30, h: BAND }), { ...emptySlot({ x: 1, y: 2, w: 3, h: 4 }), id: 'slot' }), media('tape-12'));
    const fixedLength = model.layout({ ...withElements(imageElement({ x: 50, y: BAND_TOP, w: 30, h: BAND })), ...fixed(4) }, media('tape-12'));

    expect(layout.length).toBeCloseTo(90.5, 9);
    expect(fixedLength.length).toBe(40);
    expect(kinds(fixedLength)).toEqual(['outside']);
  });

  it('warns when an Image lies partly outside the printable area', () => {
    const layout = fitModel.layout(withElements(imageElement({ x: 30, y: 0, w: 30, h: BAND })), media('tape-12'));

    expect(kinds(layout)).toEqual(['outside']);
    expect(layout.warnings[0]!.elements).toEqual(['img']);
  });
});

describe('FitModel content extent', () => {
  it('spans the image and the text as drawn, past the frame where they overflow', () => {
    // 'a' × 200 at 12 pt (4.233 mm, 0.5 em each) is 423.3 mm, centred on the 72.016 mm frame.
    const layout = model.layout(design({ text: 'a'.repeat(200), fit: 'none' }), media('paper-28x89'));

    expect(layout.extent[0]).toBeCloseTo(44.45 - 211.667, 2);
    expect(layout.extent[1]).toBeCloseTo(44.45 + 211.667, 2);
  });

  it('reaches to an Image past the end of the label', () => {
    const layout = fitModel.layout(withElements(imageElement({ x: 30, y: 2, w: 20, h: 8 })), media('tape-12'));

    expect(layout.extent[1]).toBeCloseTo(50, 9);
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

// 12 mm tape: Fit fills the 9.031 mm band at 9.031 / 1.15 = 7.853 mm; 'Keller' (3 em) is then 23.559 mm wide.
describe('FitModel auto width on tape', () => {
  const [BAND_TOP, bandEnd] = fitModel.layout(design(), media('tape-12')).band;
  const BAND = bandEnd - BAND_TOP;
  const autoText = (changes: Partial<TextElement> = {}): TextElement => ({
    ...text('auto', { x: 20, y: BAND_TOP, w: 40, h: BAND }, { text: 'Keller' }),
    autoWidth: true,
    ...changes,
  });
  const auto = { tapeLength: { mode: 'auto', fixedCm: 4 } } as const;

  it('hugs the widest line on Auto length, Fit filling the box height', () => {
    const layout = fitModel.layout({ elements: [autoText()], ...auto }, media('tape-12'));
    const [laidOut] = layout.texts;

    expect(laidOut!.sizeMm).toBeCloseTo(7.853, 3);
    expect(laidOut!.frame).toEqual([20, expect.closeTo(43.559, 3)]);
    expect(layout.length).toBeCloseTo(43.559 + 10.5, 3);
  });

  it('keeps the box width on Fixed length', () => {
    const layout = fitModel.layout({ elements: [autoText()], ...fixed(10) }, media('tape-12'));

    expect(layout.texts[0]!.frame).toEqual([20, 60]);
  });

  it('keeps the box width while the text is empty', () => {
    const layout = fitModel.layout({ elements: [autoText({ text: '' })], ...auto }, media('tape-12'));

    expect(layout.texts[0]!.frame).toEqual([20, 60]);
  });

  it('does nothing on paper', () => {
    const layout = fitModel.layout({ elements: [autoText({ box: { x: 20, y: 5, w: 40, h: 9 } })], ...auto }, media('paper-28x89'));

    expect(layout.texts[0]!.frame).toEqual([20, 60]);
  });

  it('stops at the 325.12 cm maximum: Fit makes the text smaller and the chip names it', () => {
    // 100 × 'x' is 50 em; 3251.2 − 10.5 − 3000 = 240.7 mm leaves 4.814 mm per em.
    const layout = fitModel.layout({ elements: [autoText({ box: { x: 3000, y: BAND_TOP, w: 40, h: BAND }, text: 'x'.repeat(100) })], ...auto }, media('tape-12'));

    expect(layout.length).toBe(3251.2);
    expect(layout.texts[0]!.frame).toEqual([3000, expect.closeTo(3240.7, 3)]);
    expect(layout.texts[0]!.sizeMm).toBeCloseTo(4.814, 3);
    expect(layout.warnings).toEqual([{ kind: 'tape-maximum', elements: ['auto'] }]);
  });
});

describe('FitModel Auto length from the Elements', () => {
  it('gives an empty Design 4 cm', () => {
    expect(fitModel.layout({ elements: [], tapeLength: { mode: 'auto', fixedCm: 4 } }, media('tape-12')).length).toBe(40);
  });

  it('ends 2.6 mm + 7.9 mm after the right-most Element, wherever it is in the list', () => {
    const layout = fitModel.layout(
      { elements: [line('far', { x: 100, y: 5, w: 30, h: 0.5 }), line('near', { x: 20, y: 5, w: 10, h: 0.5 })], tapeLength: { mode: 'auto', fixedCm: 4 } },
      media('tape-12'),
    );

    expect(layout.length).toBeCloseTo(140.5, 9);
    expect(layout.warnings).toEqual([]);
  });

  it('stops at 325.12 cm and names any Element that would take the tape further', () => {
    const layout = fitModel.layout(
      { elements: [line('near', { x: 20, y: 5, w: 10, h: 0.5 }), line('far', { x: 3220, y: 5, w: 30, h: 0.5 })], tapeLength: { mode: 'auto', fixedCm: 4 } },
      media('tape-12'),
    );

    expect(layout.length).toBe(3251.2);
    expect(layout.warnings).toEqual([{ kind: 'tape-maximum', elements: ['far'] }]);
  });
});

function qr(id: string, box: Box, data = 'https://example.com', changes: Partial<BarcodeElement> = {}): BarcodeElement {
  return { id, kind: 'barcode', box, locked: false, symbology: 'qr', data, options: { errorCorrection: 'M' }, ...changes };
}

// Paper is 300 dpi: one dot is 0.08467 mm. "https://example.com" at M is version 2, 25 modules; with the 4-module
// quiet zone on each side the square holds 33 modules.
describe('FitModel with QR codes', () => {
  it('fills the square box with the code and its quiet zone, module edges on whole dots', () => {
    // 20 mm = 236 dots; 236 / 33 = 7.15, so modules are 7 or 8 dots.
    const [code] = fitModel.layout(elements(qr('q', { x: 20, y: 4, w: 20, h: 20 })), media('paper-28x89')).barcodes;

    expect(code).toMatchObject({ id: 'q', x: 20, y: 4, sideDots: 236 });
    expect(code!.w).toBeCloseTo(19.981, 3);
    expect(code!.h).toBeCloseTo(19.981, 3);
    expect(code!.code).toMatchObject({ version: 2, size: 25, dotsPerModule: 7 });
    const edges = code!.code!.edges;
    expect(edges).toHaveLength(34);
    expect([edges[0], edges[1], edges[2], edges[33]]).toEqual([0, 7, 14, 236]);
    const widths = edges.slice(1).map((edge, i) => edge - edges[i]!);
    expect(new Set(widths)).toEqual(new Set([7, 8]));
  });

  it('keeps the code square in a box that is not', () => {
    const [code] = fitModel.layout(elements(qr('q', { x: 20, y: 4, w: 30, h: 20 })), media('paper-28x89')).barcodes;

    expect(code!.sideDots).toBe(236);
  });

  it('warns "QR code may not scan" under 4 dots per module, without blocking Print', () => {
    // 10 mm = 118 dots: 3 dots per module.
    const layout = fitModel.layout(elements(qr('small', { x: 20, y: 4, w: 10, h: 10 }), qr('big', { x: 40, y: 4, w: 20, h: 20 })), media('paper-28x89'));

    expect(layout.barcodes[0]!.code!.dotsPerModule).toBe(3);
    expect(layout.warnings).toEqual([{ kind: 'qr-may-not-scan', elements: ['small'] }]);
    expect(layout.tooSmallQr).toEqual([]);
  });

  it('blocks Print under 3 dots per module: "QR code too small for its data"', () => {
    // 8 mm = 94 dots: 2 dots per module.
    const layout = fitModel.layout(elements(qr('tiny', { x: 20, y: 4, w: 8, h: 8 })), media('paper-28x89'));

    expect(layout.barcodes[0]!.code!.dotsPerModule).toBe(2);
    expect(layout.tooSmallQr).toEqual(['tiny']);
    expect(kinds(layout)).toContain('qr-may-not-scan');
  });

  it('blocks Print for data too long for any QR code', () => {
    const layout = fitModel.layout(elements(qr('long', { x: 20, y: 4, w: 20, h: 20 }, 'a'.repeat(3000))), media('paper-28x89'));

    expect(layout.barcodes[0]!.code).toBeNull();
    expect(layout.tooSmallQr).toEqual(['long']);
  });

  it('does not block Print for a QR code too small for its data that lies wholly outside the Printable area', () => {
    const layout = fitModel.layout(elements(qr('tiny', { x: 100, y: 4, w: 8, h: 8 }), line('cut', { x: 10, y: 10, w: 30, h: 0.5 })), media('paper-28x89'));

    expect(layout.tooSmallQr).toEqual([]);
  });

  it('gives the same placed code for the same data, square and error correction', () => {
    const first = fitModel.layout(elements(qr('q', { x: 20, y: 4, w: 20, h: 20 })), media('paper-28x89')).barcodes[0]!.code;
    const moved = fitModel.layout(elements(qr('q', { x: 30, y: 5, w: 20, h: 20 })), media('paper-28x89')).barcodes[0]!.code;

    expect(moved).toBe(first);
  });

  it('prints nothing for a QR code without data, and neither warns nor blocks', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 20, y: 4, w: 5, h: 5 }, '')), media('paper-28x89'));

    expect(layout.barcodes[0]!.code).toBeNull();
    expect(layout.empty).toBe(true);
    expect(layout.warnings).toEqual([]);
    expect(layout.tooSmallQr).toEqual([]);
  });

  it('prints a QR code with data', () => {
    expect(fitModel.layout(elements(qr('q', { x: 20, y: 4, w: 20, h: 20 })), media('paper-28x89')).empty).toBe(false);
  });

  it('counts the QR square in the extent and the outside warning', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 80, y: 4, w: 20, h: 20 })), media('paper-28x89'));

    expect(layout.extent[1]).toBeCloseTo(99.981, 3);
    expect(kinds(layout)).toContain('outside');
  });

  it('warns "QR code is covered" when an Element is painted on top of it', () => {
    const code = qr('q', { x: 20, y: 4, w: 20, h: 20 });
    const covering = line('cut', { x: 10, y: 10, w: 40, h: 0.5 });

    expect(fitModel.layout(elements(code, covering), media('paper-28x89')).warnings).toEqual([{ kind: 'qr-covered', elements: ['q'] }]);
    expect(fitModel.layout(elements(covering, code), media('paper-28x89')).warnings).toEqual([]);
  });

  it('counts plain Text as covering only where its text is, and an empty Element not at all', () => {
    const code = qr('q', { x: 20, y: 4, w: 20, h: 20 });
    // A box 5–35 mm over the code's left part; "Ab" is 4.2 mm wide, left-aligned well before the code.
    const format = { text: 'Ab', fit: 'none', sizePt: 12 } as const;
    const beside = text('t', { x: 5, y: 4, w: 30, h: 5 }, { ...format, horizontalAlign: 'left' });
    const over = text('t', { x: 5, y: 4, w: 30, h: 5 }, { ...format, horizontalAlign: 'right' });
    const inverted = text('t', { x: 5, y: 4, w: 30, h: 5 }, { ...format, horizontalAlign: 'left', invert: true });

    expect(kinds(fitModel.layout(elements(code, beside), media('paper-28x89')))).not.toContain('qr-covered');
    expect(kinds(fitModel.layout(elements(code, over), media('paper-28x89')))).toContain('qr-covered');
    expect(kinds(fitModel.layout(elements(code, inverted), media('paper-28x89')))).toContain('qr-covered');
    expect(kinds(fitModel.layout(elements(code, emptySlot({ x: 25, y: 5, w: 5, h: 5 })), media('paper-28x89')))).not.toContain('qr-covered');
  });

  it('orders the QR chips after "outside" and before the tape maximum', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 80, y: 4, w: 10, h: 10 }), line('cut', { x: 85, y: 8, w: 10, h: 0.5 })), media('paper-28x89'));

    expect(kinds(layout)).toEqual(['outside', 'qr-may-not-scan', 'qr-covered']);
  });
});

// The address label prints up to 87.38 mm along; a 20 mm code's quiet zone is 4 of 33 modules, about 2.4 mm.
describe('FitModel QR code at the printable edge', () => {
  it('lets only its quiet zone run past the printable edge without a warning', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 69, y: 4, w: 20, h: 20 })), media('paper-28x89'));

    expect(kinds(layout)).toEqual([]);
  });

  it('warns once its modules run past the printable edge', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 70, y: 4, w: 20, h: 20 })), media('paper-28x89'));

    expect(kinds(layout)).toEqual(['outside']);
  });

  it('judges an empty QR code by its box', () => {
    const layout = fitModel.layout(elements(qr('q', { x: 69, y: 4, w: 20, h: 20 }, '')), media('paper-28x89'));

    expect(kinds(layout)).toEqual(['outside']);
  });
});

describe('FitModel with Template Fields', () => {
  const shipping = media('paper-54x101');
  const spools = templateDesign(templateById('paper-54x101-filament-spools')!, shipping, NEW_TAPE_LENGTH);
  const fill = (key: string, changes: Partial<TextElement>): Design => ({
    ...spools,
    elements: spools.elements.map((element) => (element.field?.key === key ? ({ ...element, ...changes } as DesignElement) : element)),
  });
  const laidOut = (layout: Layout, key: string) => {
    const id = spools.elements.find((element) => element.field?.key === key)!.id;
    return layout.texts.find((text) => text.id === id)!;
  };

  it('draws an untouched prefill from the catalogue, in English by default', () => {
    const captions = laidOut(fitModel.layout(spools, shipping), 'left-captions');

    expect(captions.lines.map((line) => line.text)).toEqual(['Nozzle:', 'Bed Temp:', 'Drying:', 'RGB:']);
  });

  it('draws an untouched prefill in the language asked for', () => {
    const captions = laidOut(fitModel.layout(spools, shipping, 'de'), 'left-captions');

    expect(captions.lines.map((line) => line.text)).toEqual(['Düse:', 'Druckbett:', 'Trocknung:', 'RGB:']);
  });

  it('draws an emptied prefill as nothing', () => {
    expect(laidOut(fitModel.layout(fill('left-captions', { text: '' }), shipping), 'left-captions').empty).toBe(true);
  });

  it('counts an untouched Template as nothing to print, though its Line and captions would print', () => {
    expect(fitModel.layout(spools, shipping).empty).toBe(true);
  });

  it('prints once one Field is filled in', () => {
    expect(fitModel.layout(fill('right-colour', { text: 'Red' }), shipping).empty).toBe(false);
  });

  it('prints an Element the user added to an untouched Template', () => {
    const added: DesignElement = { id: 'mine', kind: 'line', box: { x: 10, y: 10, w: 10, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'solid' };

    expect(fitModel.layout({ ...spools, elements: [...spools.elements, added] }, shipping).empty).toBe(false);
  });

  // Material: 23.5 mm wide; 40 characters are 20 em, so filling the width takes 1.175 mm = 3.3 pt.
  it('stops Shrink to fit at the Field’s 5.5 pt floor and clips below it', () => {
    const layout = fitModel.layout(fill('left-material', { text: 'x'.repeat(40) }), shipping);
    const material = laidOut(layout, 'left-material');

    expect(material.drawnSizePt).toBe(5.5);
    expect(material.clipped.horizontal).toBe(true);
    expect(layout.warnings.find((warning) => warning.kind === 'text-clipped')?.elements).toEqual([material.id]);
  });

  it('lets a Text without a floor shrink below 5.5 pt, as before', () => {
    const material = spools.elements.find((element) => element.field?.key === 'left-material')!;
    const { field: _field, ...plain } = { ...material, text: 'x'.repeat(40) } as TextElement;
    const layout = fitModel.layout({ ...spools, elements: [plain] }, shipping);

    expect(layout.texts[0]!.drawnSizePt).toBe(3.3);
    expect(layout.texts[0]!.clipped.horizontal).toBe(false);
  });
});
