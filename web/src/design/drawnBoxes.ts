import type { Box } from './Box.ts';
import type { Layout } from './Layout.ts';

/** Each laid-out Element's drawn box by id, in list order of kinds: a Text's box (its frame and band), a Line as drawn, an Image's box. */
export function drawnBoxes(layout: Layout): ReadonlyMap<string, Box> {
  const boxes = new Map<string, Box>();
  for (const text of layout.texts) {
    boxes.set(text.id, { x: text.frame[0], y: text.band[0], w: text.frame[1] - text.frame[0], h: text.band[1] - text.band[0] });
  }
  for (const line of layout.lines) {
    boxes.set(line.id, { x: line.x, y: line.y, w: line.w, h: line.h });
  }
  for (const image of layout.images) {
    boxes.set(image.id, { x: image.x, y: image.y, w: image.w, h: image.h });
  }
  return boxes;
}
