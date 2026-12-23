import { encodeBarcode } from '../barcode/encodeBarcode.ts';
import type { BarcodeElement } from './BarcodeElement.ts';
import type { BarcodeLayout } from './BarcodeLayout.ts';
import type { PlacedCode } from './PlacedCode.ts';

/** Light modules around the code on each side. */
export const QUIET_ZONE_MODULES = 4;
/** Placed codes kept, so moving or editing other Elements never encodes a QR code again. */
const CACHE_SIZE = 32;

/**
 * The per-Element fit of a Barcode: the box drives the size. The code and its 4-module quiet zone fill the square
 * (the box's shorter side, from its top-left corner, in whole dots); module edges are rounded to whole dots, so
 * longer data gives more, thinner modules and the code never shrinks. The same data, options and square give the
 * same placed code object.
 */
export class BarcodeFit {
  /** Placed codes by symbology, options, side and data; `null` for data no version holds. Oldest first. */
  private readonly cache = new Map<string, PlacedCode | null>();

  fit(barcode: BarcodeElement, mmPerDot: number): BarcodeLayout {
    const { x, y, w, h } = barcode.box;
    const sideDots = Math.max(1, Math.round(Math.min(w, h) / mmPerDot));
    const side = sideDots * mmPerDot;
    const placed = { id: barcode.id, x, y, w: side, h: side, sideDots };
    if (barcode.data === '') {
      return { ...placed, inks: false, code: null };
    }
    return { ...placed, inks: true, code: this.placedCode(barcode, sideDots) };
  }

  private placedCode(barcode: BarcodeElement, sideDots: number): PlacedCode | null {
    const key = JSON.stringify([barcode.symbology, barcode.options.errorCorrection, sideDots, barcode.data]);
    if (this.cache.has(key)) {
      return this.cache.get(key)!;
    }
    const code = this.place(barcode, sideDots);
    this.cache.set(key, code);
    if (this.cache.size > CACHE_SIZE) {
      this.cache.delete(this.cache.keys().next().value!);
    }
    return code;
  }

  private place(barcode: BarcodeElement, sideDots: number): PlacedCode | null {
    const matrix = encodeBarcode(barcode.symbology, barcode.data, barcode.options);
    if (matrix === null) {
      return null;
    }
    const modules = matrix.size + 2 * QUIET_ZONE_MODULES;
    const edges = Array.from({ length: modules + 1 }, (_, i) => Math.round((i * sideDots) / modules));
    const dotsPerModule = Math.min(...edges.slice(1).map((edge, i) => edge - edges[i]!));
    return { ...matrix, edges, dotsPerModule };
  }
}
