import { describe, expect, it } from 'vitest';
import { mediaById } from '../media/catalogue.ts';
import type { Design } from './Design.ts';
import { FONT_SIZES_PT, stepFontSize } from './fontSizes.ts';
import { followMedia, freshDesign, NEW_TEXT_FORMAT, textTemplateText } from './newDesign.ts';

describe('New Design defaults', () => {
  it('are Arimo 12 pt, no bold/italic/underline, Centre, Middle, Fit, not inverted', () => {
    expect(NEW_TEXT_FORMAT).toEqual({
      text: '',
      font: 'Arimo',
      bold: false,
      italic: false,
      underline: false,
      sizePt: 12,
      fit: 'fit',
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      invert: false,
    });
  });

  it('cannot be changed by accident', () => {
    expect(Object.isFrozen(NEW_TEXT_FORMAT)).toBe(true);
  });
});

describe('a fresh Design', () => {
  it('on paper is the Text Template: one empty, Locked, frame-following Text Field without auto width', () => {
    expect(freshDesign(mediaById('paper-28x89'))).toEqual({
      elements: [{ id: 'e1', kind: 'text', box: null, locked: true, field: { template: 'text', key: 'text' }, ...NEW_TEXT_FORMAT, autoWidth: false }],
      tapeLength: { mode: 'auto', fixedCm: 4 },
    });
  });

  it('on tape is the Text Template with its Text unlocked and on auto width, on Auto length', () => {
    expect(freshDesign(mediaById('tape-12'))).toEqual({
      elements: [{ id: 'e1', kind: 'text', box: null, locked: false, field: { template: 'text', key: 'text' }, ...NEW_TEXT_FORMAT, autoWidth: true }],
      tapeLength: { mode: 'auto', fixedCm: 4 },
    });
  });
});

describe('following the Media', () => {
  const tapeText: Design = {
    elements: [
      {
        ...textTemplateText('e1', NEW_TEXT_FORMAT, mediaById('tape-12')),
        box: { x: 20, y: 1, w: 30, h: 8 },
        text: 'Keller',
        bold: true,
        sizePt: 24,
        fit: 'none',
      },
    ],
    tapeLength: { mode: 'fixed', fixedCm: 7.5 },
  };

  it("turns a single-Text Design into the new Media's Text Template, keeping text, formatting and tape length", () => {
    expect(followMedia(tapeText, mediaById('paper-28x89'))).toEqual({
      elements: [
        {
          id: 'e1',
          kind: 'text',
          box: null,
          locked: true,
          field: { template: 'text', key: 'text' },
          ...NEW_TEXT_FORMAT,
          text: 'Keller',
          bold: true,
          sizePt: 24,
          fit: 'none',
          autoWidth: false,
        },
      ],
      tapeLength: { mode: 'fixed', fixedCm: 7.5 },
    });
  });

  it('gives a Text back to tape unlocked and on auto width', () => {
    const onPaper = followMedia(tapeText, mediaById('paper-28x89'));

    expect(followMedia(onPaper, mediaById('tape-24')).elements[0]).toMatchObject({ box: null, locked: false, autoWidth: true, text: 'Keller' });
  });

  it('leaves any other Design as it is', () => {
    const twoTexts: Design = { ...tapeText, elements: [...tapeText.elements, { ...tapeText.elements[0]!, id: 'e2' }] };
    const empty: Design = { ...tapeText, elements: [] };

    expect(followMedia(twoTexts, mediaById('paper-28x89'))).toBe(twoTexts);
    expect(followMedia(empty, mediaById('paper-28x89'))).toBe(empty);
  });
});

describe('font sizes', () => {
  it("offers DYMO's 16 sizes", () => {
    expect(FONT_SIZES_PT).toEqual([8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]);
  });

  it.each([
    [12, 1, 14],
    [12, -1, 11],
    [28, 1, 36],
    [22.3, 1, 24],
    [22.3, -1, 22],
    [8, -1, 8],
    [72, 1, 72],
    [5, 1, 8],
    [100, -1, 72],
  ] as const)('steps %s pt by %s to %s pt', (from, direction, to) => {
    expect(stepFontSize(from, direction)).toBe(to);
  });
});
