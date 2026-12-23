import type { TextElement } from '../design/TextElement.ts';
import type { TextLayout } from '../design/TextLayout.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { fieldWords } from './fieldWords.ts';
import { pxRect } from './pxRect.ts';
import { textBlockStyle } from './textBlockStyle.ts';

interface TextShapeProps {
  text: TextElement;
  laidOut: TextLayout;
  /** CSS px per mm. */
  s: number;
  colours: { readonly tape: string; readonly ink: string };
}

/**
 * A Text that isn't being edited, clipped at its box like the print; inverted, in the tape colour on an ink box.
 * An empty Field shows its Example in grey italic in a dashed blue frame, with its Hint as a tag on the top edge;
 * neither is printed.
 */
export function TextShape({ text, laidOut, s, colours }: TextShapeProps) {
  const t = useI18n();
  const block = textBlockStyle(text, laidOut, s, text.invert ? colours.tape : colours.ink);
  const box = { x: laidOut.frame[0], y: laidOut.band[0], w: laidOut.frame[1] - laidOut.frame[0], h: laidOut.band[1] - laidOut.band[0] };
  const inverted = text.invert && !laidOut.empty;
  const words = fieldWords(text.field, t);
  const emptyField = laidOut.empty && text.field !== undefined;
  return (
    <div
      class={`element label-box${emptyField ? ' field-empty' : ''}`}
      data-element={text.id}
      style={{ ...pxRect(box, s), background: inverted ? colours.ink : 'transparent' }}
    >
      {!laidOut.empty && (
        <div class="overflow-text" style={{ ...block.style, left: `${block.left}px` }}>
          {laidOut.lines.map((line) => line.text).join('\n')}
        </div>
      )}
      {emptyField && words.example !== null && (
        <div class="overflow-text field-example" style={{ ...block.style, left: `${block.left}px`, color: colours.ink }}>
          {words.example}
        </div>
      )}
      {emptyField && words.hint !== null && <span class="field-hint">{words.hint}</span>}
    </div>
  );
}
