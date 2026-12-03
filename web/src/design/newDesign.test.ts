import { describe, expect, it } from 'vitest';
import { FONT_SIZES_PT, stepFontSize } from './fontSizes.ts';
import { NEW_DESIGN } from './newDesign.ts';

describe('NEW_DESIGN', () => {
  it('is Arimo 12 pt, no bold/italic/underline, Centre, Middle, Fit, Auto length, with no text and no Image', () => {
    expect(NEW_DESIGN).toEqual({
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
      image: null,
    });
  });

  it('cannot be changed by accident', () => {
    expect(Object.isFrozen(NEW_DESIGN)).toBe(true);
    expect(Object.isFrozen(NEW_DESIGN.tapeLength)).toBe(true);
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
