import type { LocalizedName } from '../media/LocalizedName.ts';
import type { FieldSeed } from './FieldSeed.ts';

/** One Field of a Template in the catalogue. Its words are looked up in the UI language every time they are drawn. */
export interface TemplateField {
  /** A stable slug within its Template, never renamed. */
  readonly key: string;
  /** Kind, box (mm on the Template's Media), formatting and `locked`. A Text with a prefill starts as `text: null`. */
  readonly seed: FieldSeed;
  /** What goes in the Field, shown beside it; never printed. A Line has none. */
  readonly hint?: LocalizedName;
  /** A sample value drawn inside the empty Field; never printed. */
  readonly example?: LocalizedName;
  /** A value that prints (a static caption), drawn while the Text is untouched (`text: null`). */
  readonly prefill?: LocalizedName;
  /** Enter and Tab go to the next Field, and pasted line breaks become spaces. */
  readonly singleLine: boolean;
  /** The Shrink to fit floor, in pt: below it the text is clipped. */
  readonly minSizePt?: number;
}
