import type { FontSpec } from '../design/FontSpec.ts';
import type { LineMetrics } from '../design/LineMetrics.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import { cssFont } from './cssFont.ts';

/** Measured at this size and scaled to em, so rounding stays well below a dot. */
const REFERENCE_PX = 1000;

/**
 * Measures lines with a canvas, for the FitModel. Ascent and descent are the font's own
 * (`fontBoundingBox*`), so every line of a Design shares one baseline grid.
 * The bundled fonts must be loaded first (`loadBundledFonts`).
 */
export class CanvasTextMeasure implements TextMeasure {
  private readonly context: OffscreenCanvasRenderingContext2D;

  constructor() {
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    if (context === null) {
      throw new Error('no 2D canvas context');
    }
    this.context = context;
  }

  measure(line: string, font: FontSpec): LineMetrics {
    this.context.font = cssFont(font, REFERENCE_PX);
    const metrics = this.context.measureText(line);
    return {
      widthEm: metrics.width / REFERENCE_PX,
      ascentEm: metrics.fontBoundingBoxAscent / REFERENCE_PX,
      descentEm: metrics.fontBoundingBoxDescent / REFERENCE_PX,
    };
  }
}
