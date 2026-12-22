import type { Box } from './Box.ts';
import type { FieldRef } from './FieldRef.ts';

/** An Image. Its picture is kept for the session only, so the Element alone is an empty slot. */
export interface ImageElement {
  readonly id: string;
  readonly kind: 'image';
  readonly box: Box;
  readonly locked: boolean;
  readonly field?: FieldRef;
  /** Dithered like a photo instead of cut sharply into black and white. */
  readonly photo: boolean;
}
