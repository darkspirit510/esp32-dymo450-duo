import type { LocalizedName } from './LocalizedName.ts';

/** The colour combination of a tape cassette, sent to the Tape printer as `ESC C <escC>`. */
export interface TapeType {
  readonly id: string;
  /** The `*DymoTapeColor` index in `lw450dt.ppd`, which is also the `ESC C` code. */
  readonly escC: number;
  readonly name: LocalizedName;
}
