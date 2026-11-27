import { beforeAll, describe, expect, it } from 'vitest';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { CanvasTextMeasure } from './CanvasTextMeasure.ts';

const regular = { family: 'Arimo', bold: false, italic: false } as const;

describe('CanvasTextMeasure', () => {
  beforeAll(async () => {
    await loadBundledFonts();
  });

  it('measures bundled Arimo with Arial advance widths', () => {
    // Arial units per em 2048: t 569 + e 1139 + s 1024 + t 569 = 3301. No kerning pair in "test".
    const metrics = new CanvasTextMeasure().measure('test', regular);

    expect(metrics.widthEm).toBeCloseTo(3301 / 2048, 3);
  });

  it("gives the font's ascent and descent, the same for every line", () => {
    const measure = new CanvasTextMeasure();
    const tall = measure.measure('Ä', regular);
    const flat = measure.measure('—', regular);

    expect(tall.ascentEm).toBeCloseTo(flat.ascentEm, 9);
    expect(tall.descentEm).toBeCloseTo(flat.descentEm, 9);
    expect(tall.ascentEm).toBeGreaterThan(0.8);
    expect(tall.descentEm).toBeGreaterThan(0.1);
  });

  it('measures Archivo Narrow narrower than Arimo', () => {
    const measure = new CanvasTextMeasure();
    const narrow = measure.measure('Werkzeug', { ...regular, family: 'Archivo Narrow' });

    expect(narrow.widthEm).toBeLessThan(measure.measure('Werkzeug', regular).widthEm * 0.9);
  });

  it('measures bold wider than regular', () => {
    const measure = new CanvasTextMeasure();

    expect(measure.measure('Werkzeug', { ...regular, bold: true }).widthEm).toBeGreaterThan(
      measure.measure('Werkzeug', regular).widthEm,
    );
  });
});
