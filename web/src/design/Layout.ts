import type { BarcodeLayout } from './BarcodeLayout.ts';
import type { Box } from './Box.ts';
import type { LayoutWarning } from './LayoutWarning.ts';
import type { LineLayout } from './LineLayout.ts';
import type { ImageLayout } from './ImageLayout.ts';
import type { TextLayout } from './TextLayout.ts';


/**
 * Where a Design's Elements sit on a Media. All lengths are in mm in print orientation (landscape):
 * `x` runs along the Media from its leading edge, `y` across it from its edge.
 */
export interface Layout {
  /** No Element would put a single dot on the label: nothing to print. */
  readonly empty: boolean;
  /** Every Text Element, fitted in its box, in list order. */
  readonly texts: readonly TextLayout[];
  /** Every Line as drawn, in list order. */
  readonly lines: readonly LineLayout[];
  /** Every Image with its picture placed in its box, in list order. */
  readonly images: readonly ImageLayout[];
  /** Every Barcode filling its square, in list order. */
  readonly barcodes: readonly BarcodeLayout[];
  /** The QR codes with data whose thinnest module would be under 3 dots, or that no version holds: they block Print. */
  readonly tooSmallQr: readonly string[];
  /**
   * What the Printer can print on, clipping every Element: across, the printable band; along, the paper's
   * imageable length or the whole tape length. Anything outside it is not printed.
   */
  readonly printableArea: Box;
  /** The 2.6 mm inset guide along the Media, across the whole band: a faint dashed guide that never clips. */
  readonly guide: Box;
  /** The printable band across the Media, `[y0, y1]`. */
  readonly band: readonly [number, number];
  /** The band inset at both ends along the Media: the frame of a frame-following Text. */
  readonly contentFrame: readonly [number, number];
  /**
   * Along the Media, from the first to the last thing drawn (text lines, Lines and Image boxes), before clipping;
   * it reaches past the label where content overflows. `[x0, x0]` at the frame start when nothing is.
   */
  readonly extent: readonly [number, number];
  /** Label length: the tape length (end padding included), or the paper page length. */
  readonly length: number;
  /** `length` in printer dots: rows at 180 dpi on tape, the page length at 300 dpi on paper. */
  readonly lengthDots: number;
  /** One per kind that applies, in chip order. */
  readonly warnings: readonly LayoutWarning[];
}
