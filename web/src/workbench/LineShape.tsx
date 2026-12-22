import type { LineLayout } from '../design/LineLayout.ts';
import { pxRect } from './pxRect.ts';

interface LineShapeProps {
  line: LineLayout;
  /** CSS px per mm. */
  s: number;
  ink: string;
  /** One printer dot of the Media, in mm. */
  dotMm: number;
}

/** A Line on the canvas as it prints: solid, or dashed and dotted in the print's pattern, snapped to whole dots. */
export function LineShape({ line, s, ink, dotMm }: LineShapeProps) {
  const direction = line.orientation === 'horizontal' ? 'to right' : 'to bottom';
  const snapped = (mm: number) => Math.max(1, Math.round(mm / dotMm)) * dotMm * s;
  const background =
    line.dash === null
      ? ink
      : `repeating-linear-gradient(${direction}, ${ink} 0 ${snapped(line.dash[0])}px, transparent ${snapped(line.dash[0])}px ${snapped(line.dash[0]) + snapped(line.dash[1])}px)`;
  return <span class={`element label-line ${line.style}`} data-element={line.id} style={{ ...pxRect(line, s), background }} />;
}
