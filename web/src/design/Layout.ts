import type { LaidOutLine } from './LaidOutLine.ts';
import type { PlacedImage } from './PlacedImage.ts';

/** Fit warnings. None of them blocks printing. */
export type FitWarning = 'image-clipped' | 'text-clipped' | 'small-text' | 'tape-maximum';

/**
 * Where a Design's text and Image sit on a Media. All lengths are in mm in print orientation (landscape):
 * `x` runs along the Media from its leading edge, `y` across it from its edge.
 */
export interface Layout {
  /** Whitespace-only text and no Image: nothing to print, no lines, no warnings. */
  readonly empty: boolean;
  readonly lines: readonly LaidOutLine[];
  /** The size actually drawn. */
  readonly sizeMm: number;
  /** The drawn size for the size readout, rounded to one decimal. */
  readonly drawnSizePt: number;
  readonly lineHeight: number;
  readonly blockWidth: number;
  readonly blockHeight: number;
  /** Top edge of the text block across the Media. */
  readonly blockTop: number;
  /** The printable band across the Media, `[y0, y1]`. */
  readonly band: readonly [number, number];
  /**
   * The text frame along the Media, `[x0, x1]`; across, it is the band. With an Image it is what the
   * Image and the gap beside it leave of `contentFrame`.
   */
  readonly frame: readonly [number, number];
  /** The band inset at both ends along the Media: everything printed is clipped to it. */
  readonly contentFrame: readonly [number, number];
  /** The Image as placed, or `null` without one. */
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
  readonly clipped: { readonly vertical: boolean; readonly horizontal: boolean };
  readonly warnings: readonly FitWarning[];
}
