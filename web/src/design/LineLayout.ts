import type { LineElement } from './LineElement.ts';

/**
 * One Line as drawn, in mm (see `Layout` for the axes): along its box, at its thickness centred on the box.
 * The renderer snaps it to whole dots.
 */
export interface LineLayout {
  /** The Line Element's id. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly orientation: LineElement['orientation'];
  readonly style: LineElement['style'];
  /** Ink and gap lengths along a dashed or dotted Line, starting with ink at its start; `null` when solid. */
  readonly dash: readonly [ink: number, gap: number] | null;
}
