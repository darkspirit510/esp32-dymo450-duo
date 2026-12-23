import type { Media } from '../media/Media.ts';
import type { DotSize } from '../image/DotSize.ts';
import type { BarcodeElement } from './BarcodeElement.ts';
import type { Box } from './Box.ts';
import type { ImageElement } from './ImageElement.ts';
import { LINE_THICKNESS_MM, type LineElement } from './LineElement.ts';
import { NEW_TEXT_FORMAT } from './newDesign.ts';
import type { TextElement } from './TextElement.ts';

/** On tape, a new Element goes this far after the right-most one. */
const APPEND_GAP_MM = 2;
/** On tape without Elements, a new one starts after the lead-in (end padding + inset). */
const TAPE_LEAD_IN_MM = 10.5;
/** A duplicate goes this far right and down on paper. */
const DUPLICATE_OFFSET_MM = 2;
const NEW_TEXT_MM = { w: 40, h: 10 };
const NEW_LINE_LENGTH_MM = 30;
/** A new Image on paper is at most this tall. */
const NEW_IMAGE_MAX_MM = 20;
/** A new QR code's square side. */
const NEW_QR_MM = 20;

/** Where a new Element can go: the Media, its Printable area and the drawn boxes of the Elements already there. */
export interface PlacementContext {
  readonly media: Media;
  readonly printableArea: Box;
  readonly boxes: readonly Box[];
}

/**
 * A new Text with the New Design defaults: on paper 40 × 10 mm centred in the Printable area (capped to it),
 * auto width off; on tape filling the band, appended, auto width on. Until auto width acts (on tape), its box is
 * 40 mm wide there too.
 */
export function newText(id: string, context: PlacementContext): TextElement {
  const onTape = context.media.kind === 'tape';
  const area = context.printableArea;
  const box = onTape ? { x: appendX(context), y: area.y, w: NEW_TEXT_MM.w, h: area.h } : centred(NEW_TEXT_MM, area);
  return { id, kind: 'text', box, locked: false, ...NEW_TEXT_FORMAT, autoWidth: onTape };
}

/** A new solid horizontal Line, 30 mm long and 0.5 mm thick: centred on paper; appended on tape, centred across the band. */
export function newLine(id: string, context: PlacementContext): LineElement {
  const size = { w: NEW_LINE_LENGTH_MM, h: LINE_THICKNESS_MM.default };
  const area = context.printableArea;
  const box =
    context.media.kind === 'tape' ? { ...size, x: appendX(context), y: area.y + (area.h - size.h) / 2 } : centred(size, area);
  return { id, kind: 'line', box, locked: false, orientation: 'horizontal', style: 'solid' };
}

/**
 * A new Image, cut sharp, at the aspect ratio of its picture (`picture` in pixels): on paper at most 20 mm tall
 * and centred in the Printable area, scaled down to fit it; on tape filling the band, appended. Its picture is
 * put in by the caller.
 */
export function newImage(id: string, picture: DotSize, context: PlacementContext): ImageElement {
  const aspect = picture.width / picture.height;
  const area = context.printableArea;
  let box: Box;
  if (context.media.kind === 'tape') {
    box = { x: appendX(context), y: area.y, w: area.h * aspect, h: area.h };
  } else {
    const h = Math.min(NEW_IMAGE_MAX_MM, area.h, area.w / aspect);
    box = centred({ w: h * aspect, h }, area);
  }
  return { id, kind: 'image', box, locked: false, photo: false };
}

/**
 * A new empty QR code at error correction M: a 20 mm square centred in the Printable area, capped to it and kept
 * square. Paper only; tape offers no QR code.
 */
export function newQr(id: string, context: PlacementContext): BarcodeElement {
  const area = context.printableArea;
  const side = Math.min(NEW_QR_MM, area.w, area.h);
  return {
    id,
    kind: 'barcode',
    box: centred({ w: side, h: side }, area),
    locked: false,
    symbology: 'qr',
    data: '',
    options: { errorCorrection: 'M' },
  };
}

/** Where a duplicate of `box` goes: 2 mm right and down, clamped into the Printable area; on tape it is appended. */
export function duplicateBox(box: Box, context: PlacementContext): Box {
  if (context.media.kind === 'tape') {
    return { ...box, x: appendX(context) };
  }
  const area = context.printableArea;
  return {
    ...box,
    x: clampInto(box.x + DUPLICATE_OFFSET_MM, box.w, area.x, area.w),
    y: clampInto(box.y + DUPLICATE_OFFSET_MM, box.h, area.y, area.h),
  };
}

/** 2 mm after the right-most Element, or after the lead-in on empty tape. */
function appendX(context: PlacementContext): number {
  if (context.boxes.length === 0) {
    return TAPE_LEAD_IN_MM;
  }
  return Math.max(...context.boxes.map((box) => box.x + box.w)) + APPEND_GAP_MM;
}

/** A box of `size`, capped to `area`, centred in it. */
function centred(size: { readonly w: number; readonly h: number }, area: Box): Box {
  const w = Math.min(size.w, area.w);
  const h = Math.min(size.h, area.h);
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

/** `start` moved so `[start, start + size]` lies in `[from, from + room]`, or starts at `from` when it can't. */
function clampInto(start: number, size: number, from: number, room: number): number {
  return Math.max(from, Math.min(start, from + room - size));
}
