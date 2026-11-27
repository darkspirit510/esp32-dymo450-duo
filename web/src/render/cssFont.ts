import type { FontSpec } from '../design/FontSpec.ts';

/** The canvas `font` string for a face at a size in CSS pixels, e.g. `italic 700 55.75px "Arimo"`. */
export function cssFont(font: FontSpec, sizePx: number): string {
  const style = font.italic ? 'italic' : 'normal';
  const weight = font.bold ? 700 : 400;
  return `${style} ${weight} ${sizePx}px "${font.family}"`;
}
