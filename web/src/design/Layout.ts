import type { PlacedImage } from './PlacedImage.ts';
import type { TextLayout } from './TextLayout.ts';

/** Fit warnings. None of them blocks printing. */
export type FitWarning = 'image-clipped' | 'text-clipped' | 'small-text' | 'tape-maximum';

/**
 * Where a Design's Elements sit on a Media. All lengths are in mm in print orientation (landscape):
 * `x` runs along the Media from its leading edge, `y` across it from its edge.
 */
export interface Layout {
  /** No Text with more than whitespace and no Image: nothing to print. */
  readonly empty: boolean;
  /** Every Text Element, fitted in its box, in list order. */
  readonly texts: readonly TextLayout[];
  /** The printable band across the Media, `[y0, y1]`. */
  readonly band: readonly [number, number];
  /** The band inset at both ends along the Media: the frame-following Text and the docked Image are clipped to it. */
  readonly contentFrame: readonly [number, number];
  /** The docked Image as placed, or `null` without one. */
  readonly image: PlacedImage | null;
  /**
   * Along the Media, from the first to the last thing drawn (text lines and Image), before clipping;
   * it reaches past the label where content overflows. `[x0, x0]` at the frame start when nothing is.
   */
  readonly extent: readonly [number, number];
  /** Label length: the tape length (end padding included), or the paper page length. */
  readonly length: number;
  /** `length` in printer dots: rows at 180 dpi on tape, the page length at 300 dpi on paper. */
  readonly lengthDots: number;
  readonly warnings: readonly FitWarning[];
}
