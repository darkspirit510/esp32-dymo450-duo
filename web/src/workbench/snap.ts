import type { Box } from '../design/Box.ts';
import { MIN_BOX_MM, type Handle } from './dragBox.ts';

/** Lines along each axis a moved or resized box snaps to, in mm: `x` along the label, `y` across it. */
export interface SnapTargets {
  readonly x: readonly number[];
  readonly y: readonly number[];
}

/** The snapped box and the pink guide lines to draw, one per target it snapped to. */
export interface Snapped {
  readonly box: Box;
  readonly guides: SnapTargets;
}

/** Snapping reaches this far on screen: 6 px for a mouse, 10 px for touch. */
const TOLERANCE_PX = { mouse: 6, touch: 10 } as const;
/** Targets closer than this are one. */
const SAME_MM = 1e-6;

/** The snapping tolerance in mm at `s` CSS px per mm. */
export function snapToleranceMm(pointer: keyof typeof TOLERANCE_PX, s: number): number {
  return TOLERANCE_PX[pointer] / s;
}

/**
 * What a box snaps to: the label's centre lines, the printable edges, the 2.6 mm inset guide, and the edges and
 * centres of the other Elements.
 */
export function snapTargets(label: {
  readonly length: number;
  readonly across: number;
  readonly printableArea: Box;
  readonly guide: Box;
  readonly others: readonly Box[];
}): SnapTargets {
  const x = [label.length / 2];
  const y = [label.across / 2];
  for (const box of [label.printableArea, label.guide]) {
    x.push(box.x, box.x + box.w);
    y.push(box.y, box.y + box.h);
  }
  for (const box of label.others) {
    x.push(box.x, box.x + box.w / 2, box.x + box.w);
    y.push(box.y, box.y + box.h / 2, box.y + box.h);
  }
  return { x: distinct(x), y: distinct(y) };
}

/** A moved box: its nearest edge or centre on each axis snaps to a target within `toleranceMm`. */
export function snapMove(box: Box, targets: SnapTargets, toleranceMm: number): Snapped {
  const x = nearest([box.x, box.x + box.w / 2, box.x + box.w], targets.x, toleranceMm);
  const y = nearest([box.y, box.y + box.h / 2, box.y + box.h], targets.y, toleranceMm);
  return {
    box: { ...box, x: box.x + (x?.offset ?? 0), y: box.y + (y?.offset ?? 0) },
    guides: { x: x === null ? [] : [x.target], y: y === null ? [] : [y.target] },
  };
}

/** A resized box: only the edges `handle` drags snap, the opposite ones stay. It never gets smaller than snapping finds. */
export function snapResize(box: Box, handle: Handle, targets: SnapTargets, toleranceMm: number): Snapped {
  let { x, y, w, h } = box;
  const guidesX: number[] = [];
  const guidesY: number[] = [];
  if (handle.includes('w') || handle.includes('e')) {
    const west = handle.includes('w');
    const hit = nearest([west ? x : x + w], targets.x, toleranceMm);
    if (hit !== null) {
      guidesX.push(hit.target);
      if (west) {
        x += hit.offset;
        w -= hit.offset;
      } else {
        w += hit.offset;
      }
    }
  }
  if (handle.includes('n') || handle.includes('s')) {
    const north = handle.includes('n');
    const hit = nearest([north ? y : y + h], targets.y, toleranceMm);
    if (hit !== null) {
      guidesY.push(hit.target);
      if (north) {
        y += hit.offset;
        h -= hit.offset;
      } else {
        h += hit.offset;
      }
    }
  }
  // Snapping never makes a dragged side smaller than a box may be.
  if ((guidesX.length > 0 && w < MIN_BOX_MM) || (guidesY.length > 0 && h < MIN_BOX_MM)) {
    return { box, guides: { x: [], y: [] } };
  }
  return { box: { x, y, w, h }, guides: { x: guidesX, y: guidesY } };
}

/** The smallest shift that puts one of `edges` on one of `targets`, if one is within `toleranceMm`. */
function nearest(edges: readonly number[], targets: readonly number[], toleranceMm: number): { offset: number; target: number } | null {
  let best: { offset: number; target: number } | null = null;
  for (const edge of edges) {
    for (const target of targets) {
      const offset = target - edge;
      if (Math.abs(offset) <= toleranceMm && (best === null || Math.abs(offset) < Math.abs(best.offset))) {
        best = { offset, target };
      }
    }
  }
  return best;
}

function distinct(values: readonly number[]): number[] {
  const kept: number[] = [];
  for (const value of values) {
    if (!kept.some((other) => Math.abs(other - value) < SAME_MM)) {
      kept.push(value);
    }
  }
  return kept;
}
