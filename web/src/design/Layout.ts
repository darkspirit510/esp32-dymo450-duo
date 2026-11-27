import type { LaidOutLine } from './LaidOutLine.ts';

/** Fit warnings. None of them blocks printing. */
export type FitWarning = 'text-clipped' | 'small-text' | 'tape-maximum';

/**
 * Where a Design's text sits on a Media. All lengths are in mm in print orientation (landscape):
 * `x` runs along the Media from its leading edge, `y` across it from its edge.
 */
export interface Layout {
  /** Whitespace-only text: nothing to print, no lines, no warnings. */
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
  /** The text frame along the Media, `[x0, x1]`; across, it is the band. */
  readonly frame: readonly [number, number];
  /** Label length: the tape length (end padding included), or the paper page length. */
  readonly length: number;
  /** `length` in printer dots: rows at 180 dpi on tape, the page length at 300 dpi on paper. */
  readonly lengthDots: number;
  readonly clipped: { readonly vertical: boolean; readonly horizontal: boolean };
  readonly warnings: readonly FitWarning[];
}
