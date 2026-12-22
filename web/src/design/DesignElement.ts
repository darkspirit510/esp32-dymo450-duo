import type { BarcodeElement } from './BarcodeElement.ts';
import type { ImageElement } from './ImageElement.ts';
import type { LineElement } from './LineElement.ts';
import type { TextElement } from './TextElement.ts';

/** The closed set of Element kinds. */
export const ELEMENT_KINDS = ['text', 'image', 'line', 'barcode'] as const;

/** One Element of a Design. Named so it doesn't shadow the DOM's `Element`. */
export type DesignElement = TextElement | ImageElement | LineElement | BarcodeElement;
