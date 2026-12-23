import type { ModuleMatrix } from '../barcode/ModuleMatrix.ts';

/** A QR code's modules spread over its square: the module matrix plus where each module starts, in dots. */
export interface PlacedCode extends ModuleMatrix {
  /**
   * Module edges from the square's top-left, in whole dots, across the quiet zone and the code: `size + 9`
   * values from 0 to the square's side. Neighbouring modules may differ by one dot.
   */
  readonly edges: readonly number[];
  /** The thinnest module, in dots. */
  readonly dotsPerModule: number;
}
