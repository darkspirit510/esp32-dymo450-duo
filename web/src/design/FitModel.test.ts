import { describe, expect, it } from 'vitest';
import { MEDIA } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import type { Design } from './Design.ts';
import { FitModel } from './FitModel.ts';
import { NEW_DESIGN } from './newDesign.ts';
import type { TextMeasure } from './TextMeasure.ts';

/** Every character is 0.5 em wide; ascent 0.9 em, descent 0.2 em. */
const fakeMeasure: TextMeasure = {
  measure: (line) => ({ widthEm: line.length * 0.5, ascentEm: 0.9, descentEm: 0.2 }),
};

const model = new FitModel(fakeMeasure);

function media(id: Media['id']): Media {
  const found = MEDIA.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`no Media ${id}`);
  }
  return found;
}

function design(changes: Partial<Design>): Design {
  return { ...NEW_DESIGN, text: 'Test', ...changes };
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
    expect(layout.warnings).toContain('text-clipped');
  });

  it('Shrink to fit keeps the chosen size while it fits', () => {
    const layout = model.layout(design({ fit: 'shrink-to-fit', sizePt: 12 }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(12);
  });

  it('Shrink to fit makes a size that does not fit smaller', () => {
    const layout = model.layout(design({ fit: 'shrink-to-fit', sizePt: 36 }), media('tape-12'));

    expect(layout.drawnSizePt).toBe(22.3);
    expect(layout.warnings).toEqual([]);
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
    expect(layout.warnings).toContain('text-clipped');
  });
});

describe('FitModel at the 325.12 cm maximum', () => {
  it('stops the tape growing and None clips the rest', () => {
    // 300 characters at 72 pt = 3810 mm, more than fits.
    const layout = model.layout(design({ text: 'x'.repeat(300), fit: 'none', sizePt: 72 }), media('tape-24'));

    expect(layout.length).toBe(3251.2);
    expect(layout.drawnSizePt).toBe(72);
    expect(layout.clipped.horizontal).toBe(true);
    expect(layout.warnings).toEqual(['text-clipped', 'tape-maximum']);
  });

  it('Fit makes the text smaller to fit the maximum length', () => {
    // 250 em into 3230.2 mm: 12.921 mm = 36.62 pt, below the 44.5 pt that fills 24 mm tape.
    const layout = model.layout(design({ text: 'x'.repeat(500) }), media('tape-24'));

    expect(layout.length).toBe(3251.2);
    expect(layout.drawnSizePt).toBe(36.6);
    expect(layout.clipped).toEqual({ vertical: false, horizontal: false });
    expect(layout.warnings).toEqual(['tape-maximum']);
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
    expect(model.layout(design({}), media('tape-12')).warnings).toEqual([]);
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

    expect(layout.warnings.includes('small-text')).toBe(warns);
  });

  it('judges small text by the drawn size, not the chosen one', () => {
    const layout = model.layout(design({ text: 'Werkzeugschrank link', sizePt: 12, ...fixed(4) }), media('tape-12'));

    expect(layout.warnings).toEqual(['small-text']);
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

    expect(withBlankFirst.lines[1]!.baseline).toBeCloseTo(reference.lines[1]!.baseline, 9);
  });

  it('treats a Fixed length that is not a number as the minimum', () => {
    const layout = model.layout(design(fixed(Number.NaN)), media('tape-12'));

    expect(layout.length).toBe(40);
    expect(layout.lengthDots).toBe(283);
  });

  it('gives no maximum warning when a Fixed length is only clamped to it', () => {
    expect(model.layout(design(fixed(400)), media('tape-12')).warnings).toEqual([]);
  });
});

describe('FitModel with empty text', () => {
  it.each(['', '   ', ' \n\t'])('treats %j as nothing to print', (text) => {
    const layout = model.layout(design({ text }), media('tape-12'));

    expect(layout.empty).toBe(true);
    expect(layout.lines).toEqual([]);
    expect(layout.warnings).toEqual([]);
    expect(layout.length).toBe(40);
  });

  it('does not grow the tape for whitespace', () => {
    expect(model.layout(design({ text: ' '.repeat(500) }), media('tape-12')).length).toBe(40);
  });
});
