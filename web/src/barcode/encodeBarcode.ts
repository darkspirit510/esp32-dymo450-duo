import { encode } from 'uqr';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import type { ModuleMatrix } from './ModuleMatrix.ts';

/**
 * The symbology seam: a Barcode's symbology, data and options in, its module matrix out, or `null` when the data
 * is too long for the symbology. QR is encoded by `uqr` in byte mode with UTF-8, the version chosen automatically
 * at exactly the asked error correction. A 1D symbology would add a branch here, not a new Element kind.
 */
export function encodeBarcode(
  symbology: BarcodeElement['symbology'],
  data: string,
  options: BarcodeElement['options'],
): ModuleMatrix | null {
  if (symbology !== 'qr') {
    return null;
  }
  try {
    // Bytes rather than a string, so uqr always uses byte mode.
    const qr = encode([...new TextEncoder().encode(data)], { ecc: options.errorCorrection, border: 0, boostEcc: false });
    return { version: qr.version, size: qr.size, modules: qr.data };
  } catch {
    return null;
  }
}
