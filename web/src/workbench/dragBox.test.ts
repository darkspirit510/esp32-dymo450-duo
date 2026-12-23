import { describe, expect, it } from 'vitest';
import { handlesFor, moveBox, resizeBox } from './dragBox.ts';

const box = { x: 10, y: 5, w: 40, h: 10 };

describe('moveBox', () => {
  it('moves the box by the drag in mm, keeping its size', () => {
    expect(moveBox(box, 2.5, -1)).toEqual({ x: 12.5, y: 4, w: 40, h: 10 });
  });
});

describe('resizeBox', () => {
  it('drags the right edge with the east handle', () => {
    expect(resizeBox(box, 'e', 5, 3)).toEqual({ x: 10, y: 5, w: 45, h: 10 });
  });

  it('drags the left and top edges with the north-west handle, keeping the opposite corner', () => {
    expect(resizeBox(box, 'nw', 4, 2)).toEqual({ x: 14, y: 7, w: 36, h: 8 });
  });

  it('stops at 1 mm instead of turning the box over', () => {
    expect(resizeBox(box, 'w', 60, 0)).toEqual({ x: 49, y: 5, w: 1, h: 10 });
    expect(resizeBox(box, 's', 0, -30)).toEqual({ x: 10, y: 5, w: 40, h: 1 });
  });

  it('keeps the aspect ratio at a corner when asked, anchored at the opposite corner', () => {
    expect(resizeBox(box, 'se', 40, 1, { keepAspect: true })).toEqual({ x: 10, y: 5, w: 80, h: 20 });
    expect(resizeBox(box, 'nw', 20, 0, { keepAspect: true })).toEqual({ x: 30, y: 10, w: 20, h: 5 });
  });
});

describe('handlesFor', () => {
  it('gives a Text 8 handles, a Line its 2 ends and a QR code its 4 corners', () => {
    expect(handlesFor({ kind: 'text' })).toEqual(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);
    expect(handlesFor({ kind: 'line', orientation: 'horizontal' })).toEqual(['w', 'e']);
    expect(handlesFor({ kind: 'line', orientation: 'vertical' })).toEqual(['n', 's']);
    expect(handlesFor({ kind: 'barcode' })).toEqual(['nw', 'ne', 'se', 'sw']);
  });
});
