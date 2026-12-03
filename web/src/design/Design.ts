import type { DesignImage } from './DesignImage.ts';
import type { FontFamily } from './FontFamily.ts';

export const FIT_MODES = ['none', 'fit', 'shrink-to-fit'] as const;
export const HORIZONTAL_ALIGNS = ['left', 'center', 'right', 'center-block'] as const;
export const VERTICAL_ALIGNS = ['top', 'middle', 'bottom'] as const;
export const TAPE_LENGTH_MODES = ['auto', 'fixed'] as const;

export type FitMode = (typeof FIT_MODES)[number];
export type HorizontalAlign = (typeof HORIZONTAL_ALIGNS)[number];
export type VerticalAlign = (typeof VERTICAL_ALIGNS)[number];

/** The editable text block, its formatting and its Image, without its Media. */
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
  readonly tapeLength: { readonly mode: (typeof TAPE_LENGTH_MODES)[number]; readonly fixedCm: number };
  /** At most one Image, docked at one end; `null` without. Never part of the Draft. */
  readonly image: DesignImage | null;
}
