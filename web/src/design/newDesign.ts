import type { Media } from '../media/Media.ts';
import type { Design, TapeLength } from './Design.ts';
import type { FieldRef } from './FieldRef.ts';
import type { TextElement } from './TextElement.ts';

/** What a Text holds apart from its place, lock, Field and auto width. */
export type TextFormat = Omit<TextElement, 'id' | 'kind' | 'box' | 'locked' | 'field' | 'autoWidth'>;

/**
 * [Default] The New Design defaults, for every new Text and the *Text* Template. They match DYMO's Arial 12 pt
 * default; Fit is what DYMO's observed tape behaviour used.
 */
export const NEW_TEXT_FORMAT: TextFormat = Object.freeze({
  text: '',
  font: 'Arimo',
  bold: false,
  italic: false,
  underline: false,
  sizePt: 12,
  fit: 'fit',
  horizontalAlign: 'center',
  verticalAlign: 'middle',
  invert: false,
});

/** Auto length; a Fixed length starts at the 4 cm minimum. */
export const NEW_TAPE_LENGTH: TapeLength = Object.freeze({ mode: 'auto', fixedCm: 4 });

/** The Field of the *Text* Template, the only Template every Media has. */
export const TEXT_TEMPLATE_FIELD: FieldRef = Object.freeze({ template: 'text', key: 'text' });

/** The Design used when there is no Draft: the Media's *Text* Template. */
export function freshDesign(media: Media): Design {
  return { elements: [textTemplateText('e1', NEW_TEXT_FORMAT, media)], tapeLength: NEW_TAPE_LENGTH };
}

/**
 * The *Text* Template's Text on a Media, holding `format`: frame-following, Locked on paper, unlocked and on
 * auto width on tape.
 */
export function textTemplateText(id: string, format: TextFormat, media: Media): TextElement {
  const onTape = media.kind === 'tape';
  return { id, kind: 'text', box: null, locked: !onTape, field: TEXT_TEMPLATE_FIELD, ...pickFormat(format), autoWidth: onTape };
}

/**
 * A single-Text Design keeps its text and formatting on another Media and becomes that Media's *Text* Template;
 * any other Design is returned as it is.
 */
export function followMedia(design: Design, media: Media): Design {
  const [only] = design.elements;
  if (!isSingleText(design) || only?.kind !== 'text') {
    return design;
  }
  return { ...design, elements: [textTemplateText(only.id, only, media)] };
}

/** The Design's only Element is a Text, Field or not: it keeps its text and formatting on another Media. */
export function isSingleText(design: Design): boolean {
  return design.elements.length === 1 && design.elements[0]!.kind === 'text';
}

function pickFormat(text: TextFormat): TextFormat {
  const { text: content, font, bold, italic, underline, sizePt, fit, horizontalAlign, verticalAlign, invert } = text;
  return { text: content, font, bold, italic, underline, sizePt, fit, horizontalAlign, verticalAlign, invert };
}
