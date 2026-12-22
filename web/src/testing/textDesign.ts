import type { Design, TapeLength } from '../design/Design.ts';
import { NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, TEXT_TEMPLATE_FIELD, type TextFormat } from '../design/newDesign.ts';

/** The *Text* Template's single frame-following Text with these changes to the New Design defaults. */
export function textDesign(changes: Partial<TextFormat> & { readonly tapeLength?: TapeLength } = {}): Design {
  const { tapeLength = NEW_TAPE_LENGTH, ...format } = changes;
  return {
    elements: [{ id: 'e1', kind: 'text', box: null, locked: false, field: TEXT_TEMPLATE_FIELD, ...NEW_TEXT_FORMAT, ...format, autoWidth: false }],
    tapeLength,
  };
}
