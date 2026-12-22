import type { Box } from './Box.ts';
import type { FieldRef } from './FieldRef.ts';

export const LINE_ORIENTATIONS = ['horizontal', 'vertical'] as const;
export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
/** A Line's thickness, the short side of its box; it is never drawn thinner than 1 dot. */
export const LINE_THICKNESS_MM = Object.freeze({ min: 0.1, max: 5, step: 0.1, default: 0.5 });

/** A Line: its box's long side is the length, the short side the thickness. */
export interface LineElement {
  readonly id: string;
  readonly kind: 'line';
  readonly box: Box;
  readonly locked: boolean;
  readonly field?: FieldRef;
  readonly orientation: (typeof LINE_ORIENTATIONS)[number];
  readonly style: (typeof LINE_STYLES)[number];
}
