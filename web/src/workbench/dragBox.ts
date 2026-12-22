import type { Box } from '../design/Box.ts';
import type { DesignElement } from '../design/DesignElement.ts';

/** A resize handle by compass point: the edges it drags. */
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Boxes are at least this big on each side, in mm; a Line's thickness isn't touched by its handles. */
export const MIN_BOX_MM = 1;

const ALL_HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const CORNERS: readonly Handle[] = ['nw', 'ne', 'se', 'sw'];

/** The handles an Element offers: 8 on a Text or Image, the 4 corners on a QR code, the 2 ends on a Line. */
export function handlesFor(element: Pick<DesignElement, 'kind'> & { readonly orientation?: 'horizontal' | 'vertical' }): readonly Handle[] {
  if (element.kind === 'line') {
    return element.orientation === 'vertical' ? ['n', 's'] : ['w', 'e'];
  }
  if (element.kind === 'barcode') {
    return CORNERS;
  }
  return ALL_HANDLES;
}

/** A corner handle, which drags two edges at once. */
export function isCorner(handle: Handle): boolean {
  return handle.length === 2;
}

/** The box moved by `dx`, `dy` mm. */
export function moveBox(box: Box, dx: number, dy: number): Box {
  return { ...box, x: box.x + dx, y: box.y + dy };
}

/**
 * The box with the edges of `handle` dragged by `dx`, `dy` mm. The opposite edges stay; a box never turns over
 * but stops at 1 mm. With `keepAspect` a corner scales both sides by the axis that changed most, anchored at
 * the opposite corner.
 */
export function resizeBox(box: Box, handle: Handle, dx: number, dy: number, options: { keepAspect?: boolean } = {}): Box {
  let left = box.x;
  let right = box.x + box.w;
  let top = box.y;
  let bottom = box.y + box.h;
  if (handle.includes('w')) {
    left = Math.min(left + dx, right - MIN_BOX_MM);
  }
  if (handle.includes('e')) {
    right = Math.max(right + dx, left + MIN_BOX_MM);
  }
  if (handle.includes('n')) {
    top = Math.min(top + dy, bottom - MIN_BOX_MM);
  }
  if (handle.includes('s')) {
    bottom = Math.max(bottom + dy, top + MIN_BOX_MM);
  }
  if (options.keepAspect === true && isCorner(handle)) {
    const scaleW = (right - left) / box.w;
    const scaleH = (bottom - top) / box.h;
    const scale = Math.max(Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH, MIN_BOX_MM / Math.min(box.w, box.h));
    const w = box.w * scale;
    const h = box.h * scale;
    left = handle.includes('w') ? box.x + box.w - w : box.x;
    top = handle.includes('n') ? box.y + box.h - h : box.y;
    return { x: left, y: top, w, h };
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}
