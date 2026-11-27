import type { LocalizedName } from './LocalizedName.ts';
import type { PpdGeometry } from './PpdGeometry.ts';

/** A paper label size, printed on the Label printer (`lw450dl.ppd`). */
export interface PaperMedia {
  readonly id: `paper-${number}x${number}`;
  readonly kind: 'paper';
  readonly name: LocalizedName;
  /** Display size `[across, along]`, as in "28 × 89 mm". */
  readonly sizeMm: readonly [number, number];
  readonly ppd: PpdGeometry;
}
