import type { LineLayout } from '../design/LineLayout.ts';
import { pxRect } from './pxRect.ts';

interface LineShapeProps {
  line: LineLayout;
  /** CSS px per mm. */
  s: number;
  ink: string;
}

/** A Line on the canvas as it prints: solid, or dashed and dotted in the print's pattern. */
export function LineShape({ line, s, ink }: LineShapeProps) {
  const direction = line.orientation === 'horizontal' ? 'to right' : 'to bottom';
  const background =
    line.dash === null
      ? ink
      : `repeating-linear-gradient(${direction}, ${ink} 0 ${line.dash[0] * s}px, transparent ${line.dash[0] * s}px ${(line.dash[0] + line.dash[1]) * s}px)`;
  return <span class={`element label-line ${line.style}`} data-element={line.id} style={{ ...pxRect(line, s), background }} />;
}
