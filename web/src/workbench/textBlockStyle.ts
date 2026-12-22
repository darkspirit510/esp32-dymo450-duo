import type { HorizontalAlign } from '../design/Design.ts';
import type { TextElement } from '../design/TextElement.ts';
import type { TextLayout } from '../design/TextLayout.ts';
import { LINE_BOX_EM } from '../design/TextFit.ts';

/** Room for the caret at the ends of a line, in CSS px. */
export const CARET_PX = 2;

/**
 * Where a Text's block sits in its box on the canvas, at `s` CSS px per mm, and how it is styled: in the
 * FitModel's size, line box and position, in `colour`. `left` is from the box's left edge, caret room included.
 */
export function textBlockStyle(text: TextElement, laidOut: TextLayout, s: number, colour: string) {
  const frameWidth = (laidOut.frame[1] - laidOut.frame[0]) * s;
  const blockWidth = laidOut.blockWidth * s;
  const widest = Math.max(frameWidth, blockWidth);
  const boxes: Record<HorizontalAlign, readonly [left: number, width: number]> = {
    'left': [0, widest],
    'right': [frameWidth - widest, widest],
    'center': [(frameWidth - widest) / 2, widest],
    'center-block': [(frameWidth - blockWidth) / 2, blockWidth],
  };
  const [left, width] = boxes[text.horizontalAlign];
  const lineHeight = laidOut.lineHeight * s;
  return {
    left: left - CARET_PX,
    style: {
      width: `${width + 2 * CARET_PX}px`,
      top: `${(laidOut.blockTop - laidOut.band[0]) * s}px`,
      height: `${Math.max(laidOut.blockHeight * s, lineHeight)}px`,
      paddingInline: `${CARET_PX}px`,
      fontFamily: `"${text.font}"`,
      fontWeight: text.bold ? 700 : 400,
      fontStyle: text.italic ? 'italic' : 'normal',
      textDecoration: text.underline ? 'underline' : 'none',
      fontSize: `${laidOut.sizeMm * s}px`,
      lineHeight: String(LINE_BOX_EM),
      textAlign: text.horizontalAlign === 'center-block' ? 'left' : text.horizontalAlign,
      color: colour,
    },
  } as const;
}
