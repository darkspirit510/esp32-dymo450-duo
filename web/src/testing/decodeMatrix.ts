import jsQR from 'jsqr';
import type { ModuleMatrix } from '../barcode/ModuleMatrix.ts';

/** Reads a module matrix back with jsQR, drawn `scale` pixels per module with a 4-module quiet zone, black on white. */
export function decodeMatrix(matrix: ModuleMatrix, scale = 4): string | null {
  const side = (matrix.size + 8) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  matrix.modules.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (!dark) {
        return;
      }
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          data.set([0, 0, 0, 255], (((r + 4) * scale + y) * side + (c + 4) * scale + x) * 4);
        }
      }
    });
  });
  return decodeRgba(data, side, side);
}

/** Reads a QR code in an RGBA image with jsQR, or `null` when there is none it can read. */
export function decodeRgba(data: Uint8ClampedArray, width: number, height: number): string | null {
  return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null;
}
