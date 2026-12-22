import type { Box } from './Box.ts';
import type { FieldRef } from './FieldRef.ts';

export const SYMBOLOGIES = ['qr'] as const;
export const ERROR_CORRECTIONS = ['L', 'M', 'Q', 'H'] as const;

/** A Barcode. QR is the only symbology; the code fills its square box. */
export interface BarcodeElement {
  readonly id: string;
  readonly kind: 'barcode';
  readonly box: Box;
  readonly locked: boolean;
  readonly field?: FieldRef;
  readonly symbology: (typeof SYMBOLOGIES)[number];
  /** May be empty: it then prints nothing. */
  readonly data: string;
  readonly options: { readonly errorCorrection: (typeof ERROR_CORRECTIONS)[number] };
}
