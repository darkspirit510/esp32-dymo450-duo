import type { TextElement } from '../design/TextElement.ts';
import type { TextLayout } from '../design/TextLayout.ts';
import { pxRect } from './pxRect.ts';
import { textBlockStyle } from './textBlockStyle.ts';

interface TextShapeProps {
  text: TextElement;
  laidOut: TextLayout;
  /** CSS px per mm. */
  s: number;
  colours: { readonly tape: string; readonly ink: string };
}

/** A Text that isn't being edited, clipped at its box like the print; inverted, in the tape colour on an ink box. */
export function TextShape({ text, laidOut, s, colours }: TextShapeProps) {
  const block = textBlockStyle(text, laidOut, s, text.invert ? colours.tape : colours.ink);
  const box = { x: laidOut.frame[0], y: laidOut.band[0], w: laidOut.frame[1] - laidOut.frame[0], h: laidOut.band[1] - laidOut.band[0] };
  const inverted = text.invert && !laidOut.empty;
  return (
    <div class="element label-box" data-element={text.id} style={{ ...pxRect(box, s), background: inverted ? colours.ink : 'transparent' }}>
      {!laidOut.empty && (
        <div class="overflow-text" style={{ ...block.style, left: `${block.left}px` }}>
          {text.text}
        </div>
      )}
    </div>
  );
}
