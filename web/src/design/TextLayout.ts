import type { LaidOutLine } from './LaidOutLine.ts';

/**
 * One Text fitted in its box: the size actually drawn and where each line sits, in mm (see `Layout` for
 * the axes). The box of a frame-following Text is the Media's text frame.
 */
export interface TextLayout {
  /** The Text Element's id. */
  readonly id: string;
  /** Whitespace-only text: no lines, no warnings. */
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
  /** The box along the Media, `[x0, x1]`: the text is clipped to it. */
  readonly frame: readonly [number, number];
  /** The box across the Media, `[y0, y1]`: the printable band for a frame-following Text. */
  readonly band: readonly [number, number];
  readonly clipped: { readonly vertical: boolean; readonly horizontal: boolean };
  /** Drawn below the size whose strokes still print as 2 dots. */
  readonly small: boolean;
}
