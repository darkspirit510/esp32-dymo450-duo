import type { DesignElement } from './DesignElement.ts';

export const FIT_MODES = ['none', 'fit', 'shrink-to-fit'] as const;
export const HORIZONTAL_ALIGNS = ['left', 'center', 'right', 'center-block'] as const;
export const VERTICAL_ALIGNS = ['top', 'middle', 'bottom'] as const;
export const TAPE_LENGTH_MODES = ['auto', 'fixed'] as const;

export type FitMode = (typeof FIT_MODES)[number];
export type HorizontalAlign = (typeof HORIZONTAL_ALIGNS)[number];
export type VerticalAlign = (typeof VERTICAL_ALIGNS)[number];
export type TapeLength = { readonly mode: (typeof TAPE_LENGTH_MODES)[number]; readonly fixedCm: number };

/** An ordered list of Elements, last on top, plus the tape length setting; without its Media. */
export interface Design {
  /** May be empty. */
  readonly elements: readonly DesignElement[];
  /** Tape only, but kept across Media switches. `fixedCm` is kept while `mode` is `auto`. */
  readonly tapeLength: TapeLength;
}
