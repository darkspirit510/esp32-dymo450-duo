import { describe, expect, it } from 'vitest';
import { snapMove, snapResize, snapTargets, snapToleranceMm } from './snap.ts';

// An 89 × 28 mm label printable from 5.8 to 87.4 mm along and 1.5 to 26.8 mm across, guide inset at 8.4 mm.
const targets = snapTargets({
  length: 89,
  across: 28,
  printableArea: { x: 5.8, y: 1.5, w: 81.6, h: 25.3 },
  guide: { x: 8.4, y: 1.5, w: 72.2, h: 25.3 },
  others: [{ x: 50, y: 20, w: 10, h: 4 }],
});

/** Sorted, in 0.001 mm, so float sums compare. */
function sorted(values: readonly number[]): number[] {
  return values.map((value) => Math.round(value * 1000) / 1000).sort((a, b) => a - b);
}

describe('snapTargets', () => {
  it('offers the centre lines, the printable edges, the inset guide and the other Elements’ edges and centres', () => {
    expect(sorted(targets.x)).toEqual([5.8, 8.4, 44.5, 50, 55, 60, 80.6, 87.4]);
    expect(sorted(targets.y)).toEqual([1.5, 14, 20, 22, 24, 26.8]);
  });
});

describe('snapToleranceMm', () => {
  it('is 6 px for a mouse and 10 px for touch, in mm at the zoom', () => {
    expect(snapToleranceMm('mouse', 3)).toBe(2);
    expect(snapToleranceMm('touch', 5)).toBe(2);
  });
});

describe('snapMove', () => {
  it('snaps the nearest edge or centre of the moved box to a target within the tolerance, with its guide', () => {
    const snapped = snapMove({ x: 24.9, y: 6.3, w: 40, h: 10 }, targets, 0.5);

    // Its centre 44.9 is 0.4 from the label's centre 44.5; nothing across is within 0.5.
    expect(snapped.box).toEqual({ x: 24.5, y: 6.3, w: 40, h: 10 });
    expect(snapped.guides).toEqual({ x: [44.5], y: [] });
  });

  it('leaves the box alone when nothing is in reach', () => {
    const box = { x: 30, y: 8, w: 4, h: 3 };

    expect(snapMove(box, targets, 0.5)).toEqual({ box, guides: { x: [], y: [] } });
  });
});

describe('snapResize', () => {
  it('snaps only the edges the handle drags', () => {
    const snapped = snapResize({ x: 10, y: 2, w: 49.7, h: 10 }, 'e', targets, 0.5);

    expect(snapped.box).toEqual({ x: 10, y: 2, w: 50, h: 10 });
    expect(snapped.guides).toEqual({ x: [60], y: [] });
  });

  it('does not snap a box below 1 mm', () => {
    const box = { x: 59.5, y: 2, w: 1, h: 5 };

    expect(snapResize(box, 'w', targets, 0.6)).toEqual({ box, guides: { x: [], y: [] } });
  });

  it('snaps the top edge of a north handle, keeping the bottom', () => {
    const snapped = snapResize({ x: 10, y: 1.8, w: 20, h: 10 }, 'n', targets, 0.5);

    expect(snapped.box.y).toBeCloseTo(1.5);
    expect(snapped.box.y + snapped.box.h).toBeCloseTo(11.8);
  });
});
