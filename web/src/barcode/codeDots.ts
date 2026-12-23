import { QUIET_ZONE_MODULES } from '../design/BarcodeFit.ts';
import type { PlacedCode } from '../design/PlacedCode.ts';
import type { DotMask } from '../image/DotMask.ts';

/** A placed code as the dots it prints over its square, quiet zone included: what the canvas shows. */
export function codeDots(code: PlacedCode): DotMask {
  const side = code.edges.at(-1) ?? 0;
  const dots = new Uint8Array(side * side);
  code.modules.forEach((row, r) => {
    const top = code.edges[r + QUIET_ZONE_MODULES]!;
    const bottom = code.edges[r + QUIET_ZONE_MODULES + 1]!;
    row.forEach((dark, c) => {
      if (!dark) {
        return;
      }
      const left = code.edges[c + QUIET_ZONE_MODULES]!;
      const right = code.edges[c + QUIET_ZONE_MODULES + 1]!;
      for (let y = top; y < bottom; y++) {
        dots.fill(1, y * side + left, y * side + right);
      }
    });
  });
  return { width: side, height: side, dots, isBlack: (x, y) => dots[y * side + x] === 1 };
}
