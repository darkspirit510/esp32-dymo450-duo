import type { LocalizedName } from './LocalizedName.ts';
import type { PpdGeometry } from './PpdGeometry.ts';

/** A D1 tape width, printed on the Tape printer (`lw450dt.ppd`). */
export interface TapeMedia {
  readonly id: `tape-${number}`;
  readonly kind: 'tape';
  readonly name: LocalizedName;
  /** The tape width, which is also its display size. */
  readonly widthMm: number;
  readonly ppd: PpdGeometry;
}
