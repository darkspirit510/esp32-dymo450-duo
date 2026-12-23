import type { PlacedCode } from './PlacedCode.ts';

/** One Barcode as laid out, in mm (see `Layout` for the axes): its square as drawn, and its code inside it. */
export interface BarcodeLayout {
  /** The Barcode Element's id. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** The square's side, a whole number of dots. */
  readonly w: number;
  readonly h: number;
  /** The square's side in dots of the Media. */
  readonly sideDots: number;
  /** Data was given: the square is painted, quiet zone included, or blocks Print when the code doesn't fit. */
  readonly inks: boolean;
  /** The code filling the square, or `null` without data or with more data than any version holds. */
  readonly code: PlacedCode | null;
}
