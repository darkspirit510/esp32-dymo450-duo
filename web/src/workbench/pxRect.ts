import type { Box } from '../design/Box.ts';

/** A box in mm as absolute CSS position and size, at `s` CSS px per mm. */
export function pxRect(box: Box, s: number): { left: string; top: string; width: string; height: string } {
  return { left: `${box.x * s}px`, top: `${box.y * s}px`, width: `${box.w * s}px`, height: `${box.h * s}px` };
}
