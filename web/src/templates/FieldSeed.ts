import type { BarcodeElement } from '../design/BarcodeElement.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import type { LineElement } from '../design/LineElement.ts';
import type { TextElement } from '../design/TextElement.ts';

/** What a Field's Element starts as, without its id and Field reference: kind, box, formatting and lock. */
export type FieldSeed =
  | Omit<TextElement, 'id' | 'field'>
  | Omit<ImageElement, 'id' | 'field' | 'picture'>
  | Omit<LineElement, 'id' | 'field'>
  | Omit<BarcodeElement, 'id' | 'field'>;
