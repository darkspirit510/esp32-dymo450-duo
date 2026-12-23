import { BarcodeFit } from './BarcodeFit.ts';
import type { BarcodeLayout } from './BarcodeLayout.ts';
import { containedDotSize } from '../image/containedDotSize.ts';
import { alongImageablePoints, dpiOf, mediaDots } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { Box } from './Box.ts';
import type { Design } from './Design.ts';
import type { ImageElement } from './ImageElement.ts';
import type { ImageLayout } from './ImageLayout.ts';
import type { LaidOutLine } from './LaidOutLine.ts';
import { LineFit } from './LineFit.ts';
import type { LineLayout } from './LineLayout.ts';
import type { Layout } from './Layout.ts';
import { WARNING_KINDS, type LayoutWarning, type WarningKind } from './LayoutWarning.ts';
import { CLIP_TOLERANCE_MM, TextFit } from './TextFit.ts';
import type { TextLayout } from './TextLayout.ts';
import type { TextMeasure } from './TextMeasure.ts';

const MM_PER_INCH = 25.4;
const MM_PER_PT = MM_PER_INCH / 72;

/** The text frame is the printable band, inset this much at both ends along the Media. */
export const TEXT_FRAME_INSET_MM = 2.6;
/**
 * Blank tape at each end, so each end's blank (padding + inset) is the printer's own leader, 75 lines at
 * 180 dpi = 10.6 mm. "Test Test Test" on 12 mm tape then comes out 68.6 mm long; DYMO Label v8 makes it 68.7 mm.
 */
export const TAPE_END_PADDING_MM = 7.9;
export const TAPE_MIN_MM = 40;
export const TAPE_MAX_MM = 3251.2;
/** A QR code's thinnest module under this many dots may not scan (#99). */
const QR_SCAN_DOTS = 4;
/** Under this many dots a QR code blocks Print: 2-dot modules didn't scan on the real printer (#99). */
const QR_PRINT_DOTS = 3;

/**
 * The label-level layout of a Design on a Media: the Printable area, the inset guide, the tape length, the
 * extent, warnings and what blocks Print. It gives each Element room and asks its per-Element fit (`TextFit`,
 * `LineFit`) for the result, never looking inside it. A frame-following Text (`box: null`) gets the text frame,
 * which on Auto length tape hugs its widest line; a Text with a box gets that box, and so does an Image, whose
 * picture is drawn contained and centred in it. Pure: the only outside input is the injected text measurement.
 */
export class FitModel {
  private readonly textFit: TextFit;
  private readonly lineFit = new LineFit();
  private readonly barcodeFit = new BarcodeFit();

  constructor(
    measurer: TextMeasure,
  ) {
    this.textFit = new TextFit(measurer);
  }

  layout(design: Design, media: Media): Layout {
    const isTape = media.kind === 'tape';
    const textElements = design.elements.filter((element) => element.kind === 'text');
    const following = textElements.filter((text) => text.box === null);

    const [x0, , x1] = media.ppd.imageableArea;
    const [alongStart, alongEnd] = alongImageablePoints(media);
    const band = [x0 * MM_PER_PT, x1 * MM_PER_PT] as const;

    const autoLength = isTape && design.tapeLength.mode === 'auto';
    const dots = mediaDots(media);
    const mmPerDot = MM_PER_INCH / dots.dpi;

    const endSpace = TAPE_END_PADDING_MM + TEXT_FRAME_INSET_MM;
    // Paper: the frame keeps the larger unprintable end at both ends, so Centre centres on the label.
    const paperEnd = Math.max(alongStart, media.ppd.pageSize[1] - alongEnd) * MM_PER_PT + TEXT_FRAME_INSET_MM;
    let length: number;
    // The length the frame-following Texts' own frame is worked out from: on Auto length, their text alone.
    let textLength: number;
    // How wide Fit may make the frame-following Texts.
    let fitWidth: number;
    let hitMaximum = false;
    if (autoLength) {
      fitWidth = Infinity;
      // How wide each frame-following Text is with the width unlimited; the band stands in for its frame.
      const widest = Math.max(0, ...following.map((text) => this.textFit.fit(text, { frame: band, band, fitWidth }, media).blockWidth));
      const wanted = widest + 2 * endSpace;
      textLength = clamp(wanted, TAPE_MIN_MM, TAPE_MAX_MM);
      // Every Element with a box of its own is on the tape too, up to its right edge and the end space after it.
      const reach = Math.max(0, ...design.elements.map((element) => (element.box === null ? 0 : element.box.x + element.box.w + endSpace)));
      length = clamp(Math.max(wanted, reach), TAPE_MIN_MM, TAPE_MAX_MM);
      if (wanted > TAPE_MAX_MM) {
        hitMaximum = true;
        fitWidth = TAPE_MAX_MM - 2 * endSpace;
      }
    } else if (isTape) {
      const asked = design.tapeLength.fixedCm * 10;
      length = Number.isFinite(asked) ? clamp(asked, TAPE_MIN_MM, TAPE_MAX_MM) : TAPE_MIN_MM;
      textLength = length;
      fitWidth = length - 2 * endSpace;
    } else {
      length = media.ppd.pageSize[1] * MM_PER_PT;
      textLength = length;
      fitWidth = length - 2 * paperEnd;
    }
    const end = isTape ? endSpace : paperEnd;
    const contentFrame = [end, textLength - end] as const;

    const texts = textElements.map((text) => {
      const box = text.box;
      if (box === null) {
        return this.textFit.fit(text, { frame: contentFrame, band, fitWidth }, media);
      }
      return this.textFit.fit(text, { frame: [box.x, box.x + box.w], band: [box.y, box.y + box.h], fitWidth: box.w }, media);
    });

    const lines = design.elements.filter((element) => element.kind === 'line').map((line) => this.lineFit.fit(line, media));
    const images = design.elements.filter((element) => element.kind === 'image').map((image) => this.imageFit(image, mmPerDot));
    const barcodes = design.elements.filter((element) => element.kind === 'barcode').map((barcode) => this.barcodeFit.fit(barcode, mmPerDot));

    const printableAlong = isTape ? ([0, length] as const) : ([alongStart * MM_PER_PT, alongEnd * MM_PER_PT] as const);
    const printableArea = span(printableAlong, band);
    const order = new Map(design.elements.map((element, i) => [element.id, i]));
    // Every Element by its drawn box and whether it has anything to print (a Line always has), in list order.
    const boxes = [
      ...texts.map((text) => ({ id: text.id, box: span(text.frame, text.band), inks: !text.empty })),
      ...lines.map((line): { id: string; box: Box; inks: boolean } => ({ id: line.id, box: line, inks: true })),
      ...images.map((image) => ({ id: image.id, box: image, inks: image.picture !== null })),
      ...barcodes.map((barcode): { id: string; box: Box; inks: boolean } => ({ id: barcode.id, box: barcode, inks: barcode.inks })),
    ].sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    // What each Element paints, in list order: covering a QR code means painting over its square later in the list.
    const painted = [
      ...texts.filter((text) => !text.empty).map((text) => ({ id: text.id, box: textPaint(text, design) })),
      ...lines.map((line) => ({ id: line.id, box: line as Box })),
      ...images.flatMap((image) => (image.picture === null ? [] : [{ id: image.id, box: pictureBox(image) }])),
      ...barcodes.flatMap((barcode) => (barcode.code === null ? [] : [{ id: barcode.id, box: barcode as Box }])),
    ].sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    const covered = (barcode: BarcodeLayout) =>
      painted.some(({ id, box }) => order.get(id)! > order.get(barcode.id)! && overlaps(box, barcode));

    const named: Record<WarningKind, string[]> = {
      'text-clipped': texts.filter((text) => text.clipped.vertical || text.clipped.horizontal).map((text) => text.id),
      'small-text': texts.filter((text) => text.small).map((text) => text.id),
      'outside': boxes.filter(({ box }) => !within(box, printableArea)).map(({ id }) => id),
      'qr-may-not-scan': barcodes.filter((barcode) => barcode.code !== null && barcode.code.dotsPerModule < QR_SCAN_DOTS).map((barcode) => barcode.id),
      'qr-covered': barcodes.filter((barcode) => barcode.code !== null && covered(barcode)).map((barcode) => barcode.id),
      'tape-maximum': hitMaximum ? following.filter((text) => text.text.trim() !== '').map((text) => text.id) : [],
    };
    const warnings: LayoutWarning[] = WARNING_KINDS.filter((kind) => named[kind].length > 0).map((kind) => ({ kind, elements: named[kind] }));

    return {
      printableArea,
      guide: span([end, length - end], band),
      // Nothing to print: no Element would put a single dot on the label.
      empty: !boxes.some(({ box, inks }) => inks && overlaps(box, printableArea)),
      texts,
      lines,
      images,
      barcodes,
      tooSmallQr: barcodes
        .filter((barcode) => barcode.inks && overlaps(barcode, printableArea))
        .filter((barcode) => barcode.code === null || barcode.code.dotsPerModule < QR_PRINT_DOTS)
        .map((barcode) => barcode.id),
      band,
      contentFrame,
      extent: this.extent(texts.flatMap((text) => text.lines), [...lines, ...images, ...barcodes], contentFrame),
      length,
      lengthDots: dots.pageLength ?? Math.round((length / MM_PER_INCH) * dpiOf(media)),
      warnings,
    };
  }

  /** An Image's picture contained and centred in its box, in whole dots; an empty slot draws none. */
  private imageFit(image: ImageElement, mmPerDot: number): ImageLayout {
    const { x, y, w, h } = image.box;
    const picture = image.picture;
    if (picture === undefined) {
      return { id: image.id, x, y, w, h, picture: null };
    }
    const size = containedDotSize(picture.source, { width: w / mmPerDot, height: h / mmPerDot }, image.photo);
    const width = size.width * mmPerDot;
    const height = size.height * mmPerDot;
    return {
      id: image.id,
      x,
      y,
      w,
      h,
      picture: { x: x + (w - width) / 2, y: y + (h - height) / 2, width, height, widthDots: size.width, heightDots: size.height },
    };
  }

  /** From the first to the last text line, Line or Image box along the Media, or the frame start when there is none. */
  private extent(textLines: readonly LaidOutLine[], boxes: readonly Box[], contentFrame: readonly [number, number]): readonly [number, number] {
    const spans = textLines.filter((line) => line.width > 0).map((line) => [line.x, line.x + line.width] as const);
    spans.push(...boxes.map((box) => [box.x, box.x + box.w] as const));
    if (spans.length === 0) {
      return [contentFrame[0], contentFrame[0]];
    }
    return [Math.min(...spans.map(([start]) => start)), Math.max(...spans.map(([, end]) => end))];
  }
}

/** Where a Text paints: an inverted one its whole box, a plain one its text block, clipped to its box. */
function textPaint(text: TextLayout, design: Design): Box {
  const box = span(text.frame, text.band);
  const element = design.elements.find((candidate) => candidate.id === text.id);
  if (element?.kind === 'text' && element.invert) {
    return box;
  }
  const inked = text.lines.filter((line) => line.width > 0);
  if (inked.length === 0) {
    return { ...box, w: 0, h: 0 };
  }
  const left = Math.max(box.x, Math.min(...inked.map((line) => line.x)));
  const right = Math.min(box.x + box.w, Math.max(...inked.map((line) => line.x + line.width)));
  const top = Math.max(box.y, text.blockTop);
  const bottom = Math.min(box.y + box.h, text.blockTop + text.blockHeight);
  return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
}

/** Where an Image's picture is drawn, white included. */
function pictureBox(image: ImageLayout): Box {
  const placed = image.picture!;
  return { x: placed.x, y: placed.y, w: placed.width, h: placed.height };
}

/** `inner` lies inside `outer`, give or take the clipping tolerance. */
function within(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x - CLIP_TOLERANCE_MM &&
    inner.y >= outer.y - CLIP_TOLERANCE_MM &&
    inner.x + inner.w <= outer.x + outer.w + CLIP_TOLERANCE_MM &&
    inner.y + inner.h <= outer.y + outer.h + CLIP_TOLERANCE_MM
  );
}

/** `a` and `b` share more than the clipping tolerance in both directions. */
function overlaps(a: Box, b: Box): boolean {
  return (
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > CLIP_TOLERANCE_MM &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > CLIP_TOLERANCE_MM
  );
}

/** The box spanning `along` and `across`. */
function span(along: readonly [number, number], across: readonly [number, number]): Box {
  return { x: along[0], y: across[0], w: along[1] - along[0], h: across[1] - across[0] };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
