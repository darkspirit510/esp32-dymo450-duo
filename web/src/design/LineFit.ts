import { dpiOf } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import { LINE_THICKNESS_MM, type LineElement } from './LineElement.ts';
import type { LineLayout } from './LineLayout.ts';

const MM_PER_INCH = 25.4;

/**
 * The per-Element fit of a Line: its box's long side is the length, the short side the thickness, kept within
 * 0.1–5 mm and never thinner than one dot of the Media. The thickness is centred on the box. Dashes and dots
 * are given in mm; the renderer snaps them to whole dots.
 */
export class LineFit {
  fit(line: LineElement, media: Media): LineLayout {
    const { box, orientation, style } = line;
    const dot = MM_PER_INCH / dpiOf(media);
    const stored = orientation === 'horizontal' ? box.h : box.w;
    const thickness = Math.max(dot, Math.min(LINE_THICKNESS_MM.max, Math.max(LINE_THICKNESS_MM.min, stored)));
    const placed = { id: line.id, orientation, style, dash: this.dash(style, thickness) };
    if (orientation === 'horizontal') {
      return { ...placed, x: box.x, y: box.y + (box.h - thickness) / 2, w: box.w, h: thickness };
    }
    return { ...placed, x: box.x + (box.w - thickness) / 2, y: box.y, w: thickness, h: box.h };
  }

  /**
   * [Default] A dash is 3 × the thickness but at least 2 mm, with a gap of 2 × but at least 1 mm. A dot is as
   * long as the Line is thick, with a gap as long but at least 0.35 mm, so even a 1-dot Line reads as dotted
   * rather than grey.
   */
  private dash(style: LineElement['style'], thickness: number): LineLayout['dash'] {
    if (style === 'dashed') {
      return [Math.max(3 * thickness, 2), Math.max(2 * thickness, 1)];
    }
    if (style === 'dotted') {
      return [thickness, Math.max(thickness, 0.35)];
    }
    return null;
  }
}
