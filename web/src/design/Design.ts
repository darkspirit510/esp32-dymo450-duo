import type { FontFamily } from './FontFamily.ts';

export type FitMode = 'none' | 'fit' | 'shrink-to-fit';
export type HorizontalAlign = 'left' | 'center' | 'right' | 'center-block';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

/** The editable text block and its formatting, without its Media. */
export interface Design {
  /** Lines are split on `\n` only; nothing wraps. */
  readonly text: string;
  readonly font: FontFamily;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  /** The chosen size. Fit and Shrink to fit may draw a different one. */
  readonly sizePt: number;
  readonly fit: FitMode;
  readonly horizontalAlign: HorizontalAlign;
  readonly verticalAlign: VerticalAlign;
  /** Tape only, but kept across Media switches. `fixedCm` is kept while `mode` is `auto`. */
  readonly tapeLength: { readonly mode: 'auto' | 'fixed'; readonly fixedCm: number };
}
