import type { Box } from './Box.ts';
import type { FitMode, HorizontalAlign, VerticalAlign } from './Design.ts';
import type { FieldRef } from './FieldRef.ts';
import type { FontFamily } from './FontFamily.ts';

/** A Text: lines of text with their own formatting, fitted inside the Element's box. */
export interface TextElement {
  readonly id: string;
  readonly kind: 'text';
  /** `null` follows this Media's text frame (the *Text* Template's Text); otherwise mm on the Media. */
  readonly box: Box | null;
  readonly locked: boolean;
  readonly field?: FieldRef;
  /**
   * Lines are split on `\n` only; nothing wraps. `null` is a Field's untouched prefill, drawn from the Template
   * catalogue in the UI language until the first edit copies it in.
   */
  readonly text: string | null;
  readonly font: FontFamily;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  /** The chosen size. Fit and Shrink to fit may draw a different one. */
  readonly sizePt: number;
  readonly fit: FitMode;
  readonly horizontalAlign: HorizontalAlign;
  readonly verticalAlign: VerticalAlign;
  /** White text on a black box. */
  readonly invert: boolean;
  /** Tape only: the box hugs the widest line while the tape is on Auto length. */
  readonly autoWidth: boolean;
}
