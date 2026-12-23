import type { Box } from './Box.ts';
import type { FieldRef } from './FieldRef.ts';
import type { Picture } from './Picture.ts';

/** An Image: a picture kept whole inside its box. Without a picture it is an empty slot, which prints nothing. */
export interface ImageElement {
  readonly id: string;
  readonly kind: 'image';
  readonly box: Box;
  readonly locked: boolean;
  readonly field?: FieldRef;
  /** Dithered like a photo instead of cut sharply into black and white. */
  readonly photo: boolean;
  /** Kept for the session only: the Draft never holds it, so a reloaded Image is an empty slot. */
  readonly picture?: Picture;
}
