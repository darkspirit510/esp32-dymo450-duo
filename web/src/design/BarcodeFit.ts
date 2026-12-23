import { encodeBarcode } from '../barcode/encodeBarcode.ts';
import type { BarcodeElement } from './BarcodeElement.ts';
import type { BarcodeLayout } from './BarcodeLayout.ts';

/** Light modules around the code on each side. */
export const QUIET_ZONE_MODULES = 4;

/**
 * The per-Element fit of a Barcode: the box drives the size. The code and its 4-module quiet zone fill the square
 * (the box's shorter side, from its top-left corner, in whole dots); module edges are rounded to whole dots, so
 * longer data gives more, thinner modules and the code never shrinks.
 */
export class BarcodeFit {
  fit(barcode: BarcodeElement, mmPerDot: number): BarcodeLayout {
    const { x, y, w, h } = barcode.box;
    const sideDots = Math.max(1, Math.round(Math.min(w, h) / mmPerDot));
    const side = sideDots * mmPerDot;
    const placed = { id: barcode.id, x, y, w: side, h: side, sideDots };
    if (barcode.data === '') {
      return { ...placed, inks: false, code: null };
    }
    const matrix = encodeBarcode(barcode.symbology, barcode.data, barcode.options);
    if (matrix === null) {
      return { ...placed, inks: true, code: null };
    }
    const modules = matrix.size + 2 * QUIET_ZONE_MODULES;
    const edges = Array.from({ length: modules + 1 }, (_, i) => Math.round((i * sideDots) / modules));
    const dotsPerModule = Math.min(...edges.slice(1).map((edge, i) => edge - edges[i]!));
    return { ...placed, inks: true, code: { ...matrix, edges, dotsPerModule } };
  }
}
