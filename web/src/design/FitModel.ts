import { imageDotSize } from '../image/imageDotSize.ts';
import { alongImageablePoints, dpiOf, mediaDots } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { Box } from './Box.ts';
import type { Design } from './Design.ts';
import type { DesignImage } from './DesignImage.ts';
import type { LaidOutLine } from './LaidOutLine.ts';
import { LineFit } from './LineFit.ts';
import type { LineLayout } from './LineLayout.ts';
import type { Layout } from './Layout.ts';
import { WARNING_KINDS, type LayoutWarning, type WarningKind } from './LayoutWarning.ts';
import type { PlacedImage } from './PlacedImage.ts';
import { blockTopIn, CLIP_TOLERANCE_MM, TextFit } from './TextFit.ts';
import type { TextMeasure } from './TextMeasure.ts';

const MM_PER_INCH = 25.4;
const MM_PER_PT = MM_PER_INCH / 72;

/** The text frame is the printable band, inset this much at both ends along the Media. */
export const TEXT_FRAME_INSET_MM = 2.6;
/** Between an Image and the text beside it. */
export const IMAGE_GAP_MM = 2;
/**
 * Blank tape at each end, so each end's blank (padding + inset) is the printer's own leader, 75 lines at
 * 180 dpi = 10.6 mm. "Test Test Test" on 12 mm tape then comes out 68.6 mm long; DYMO Label v8 makes it 68.7 mm.
 */
export const TAPE_END_PADDING_MM = 7.9;
export const TAPE_MIN_MM = 40;
export const TAPE_MAX_MM = 3251.2;

/**
 * The label-level layout of a Design on a Media: the Printable area, the inset guide, the tape length, the
 * extent, warnings and what blocks Print. It gives each Element room and asks its per-Element fit (`TextFit`,
 * `LineFit`) for the result, never looking inside it. A frame-following Text (`box: null`) gets the text frame,
 * which on Auto length tape hugs its widest line; a Text with a box gets that box. Until Images become
 * Elements, the session's one docked Image takes its end of the text frame. Pure: the only outside input is the
 * injected text measurement.
 */
export class FitModel {
  private readonly textFit: TextFit;
  private readonly lineFit = new LineFit();

  constructor(
    measurer: TextMeasure,
  ) {
    this.textFit = new TextFit(measurer);
  }

  layout(design: Design, media: Media, image: DesignImage | null = null): Layout {
    const isTape = media.kind === 'tape';
    const textElements = design.elements.filter((element) => element.kind === 'text');
    const following = textElements.filter((text) => text.box === null);

    const [x0, , x1] = media.ppd.imageableArea;
    const [alongStart, alongEnd] = alongImageablePoints(media);
    const band = [x0 * MM_PER_PT, x1 * MM_PER_PT] as const;

    // How wide each frame-following Text would be with the width unlimited, as on Auto length tape.
    const unlimited = following.map((text) => this.textFit.fit(text, { frame: band, band, fitWidth: Infinity }, media));
    // The docked Image's gap is kept only beside frame-following text.
    const empty = unlimited.every((text) => text.empty);

    const dots = mediaDots(media);
    const mmPerDot = MM_PER_INCH / dots.dpi;
    // Never taller than the band; the tiny allowance keeps a whole band from rounding just below it.
    const imageDots =
      image === null ? null : imageDotSize(image.source, Math.min(image.heightMm / mmPerDot + 1e-9, dots.band), image.photo);
    const imageWidth = (imageDots?.width ?? 0) * mmPerDot;
    const imageHeight = (imageDots?.height ?? 0) * mmPerDot;
    // What the Image takes from the text frame: its width, and the gap when there is text beside it.
    const reserve = image === null ? 0 : imageWidth + (empty ? 0 : IMAGE_GAP_MM);

    const endSpace = TAPE_END_PADDING_MM + TEXT_FRAME_INSET_MM;
    // Paper: the frame keeps the larger unprintable end at both ends, so Centre centres on the label.
    const paperEnd = Math.max(alongStart, media.ppd.pageSize[1] - alongEnd) * MM_PER_PT + TEXT_FRAME_INSET_MM;
    let length: number;
    // How wide Fit may make the frame-following Texts.
    let fitWidth: number;
    let hitMaximum = false;
    if (isTape && design.tapeLength.mode === 'auto') {
      fitWidth = Infinity;
      const widest = Math.max(0, ...unlimited.map((text) => text.blockWidth));
      const wanted = widest + reserve + 2 * endSpace;
      length = clamp(wanted, TAPE_MIN_MM, TAPE_MAX_MM);
      if (wanted > TAPE_MAX_MM) {
        hitMaximum = true;
        fitWidth = TAPE_MAX_MM - 2 * endSpace - reserve;
      }
    } else if (isTape) {
      const asked = design.tapeLength.fixedCm * 10;
      length = Number.isFinite(asked) ? clamp(asked, TAPE_MIN_MM, TAPE_MAX_MM) : TAPE_MIN_MM;
      fitWidth = length - 2 * endSpace - reserve;
    } else {
      length = media.ppd.pageSize[1] * MM_PER_PT;
      fitWidth = length - 2 * paperEnd - reserve;
    }
    const contentFrame = isTape ? ([endSpace, length - endSpace] as const) : ([paperEnd, length - paperEnd] as const);
    const frame = this.textFrame(image?.side ?? 'left', contentFrame, reserve);

    const texts = textElements.map((text) => {
      const box = text.box;
      if (box === null) {
        return this.textFit.fit(text, { frame, band, fitWidth }, media);
      }
      return this.textFit.fit(text, { frame: [box.x, box.x + box.w], band: [box.y, box.y + box.h], fitWidth: box.w }, media);
    });

    // Across, the Image follows the first frame-following Text's vertical alignment.
    const imageAlign = following[0]?.verticalAlign ?? 'middle';
    const placedImage: PlacedImage | null =
      imageDots === null
        ? null
        : {
            x: this.imageX(image?.side ?? 'left', empty, contentFrame, imageWidth),
            y: blockTopIn(imageAlign, band, imageHeight),
            width: imageWidth,
            height: imageHeight,
            widthDots: imageDots.width,
            heightDots: imageDots.height,
            clipped: imageWidth > contentFrame[1] - contentFrame[0] + CLIP_TOLERANCE_MM,
          };

    const lines = design.elements.filter((element) => element.kind === 'line').map((line) => this.lineFit.fit(line, media));

    const printableAlong = isTape ? ([0, length] as const) : ([alongStart * MM_PER_PT, alongEnd * MM_PER_PT] as const);
    const printableArea = span(printableAlong, band);
    const order = new Map(design.elements.map((element, i) => [element.id, i]));
    // Every Element by its drawn box and whether it has anything to print (a Line always has), in list order.
    const boxes = [
      ...texts.map((text) => ({ id: text.id, box: span(text.frame, text.band), inks: !text.empty })),
      ...lines.map((line): { id: string; box: Box; inks: boolean } => ({ id: line.id, box: line, inks: true })),
    ].sort((a, b) => order.get(a.id)! - order.get(b.id)!);

    const named: Record<WarningKind, string[]> = {
      'text-clipped': texts.filter((text) => text.clipped.vertical || text.clipped.horizontal).map((text) => text.id),
      'small-text': texts.filter((text) => text.small).map((text) => text.id),
      'outside': boxes.filter(({ box }) => !within(box, printableArea)).map(({ id }) => id),
      'tape-maximum': !empty && hitMaximum ? unlimited.filter((text) => !text.empty).map((text) => text.id) : [],
    };
    const warnings: LayoutWarning[] = WARNING_KINDS.filter((kind) => named[kind].length > 0).map((kind) => ({ kind, elements: named[kind] }));

    return {
      printableArea,
      guide: span(contentFrame, band),
      // Nothing to print: no Element would put a single dot on the label.
      empty: image === null && !boxes.some(({ box, inks }) => inks && overlaps(box, printableArea)),
      texts,
      lines,
      band,
      contentFrame,
      image: placedImage,
      extent: this.extent(texts.flatMap((text) => text.lines), lines, placedImage, contentFrame),
      length,
      lengthDots: dots.pageLength ?? Math.round((length / MM_PER_INCH) * dpiOf(media)),
      warnings,
    };
  }

  /** What the Image (and the gap) leave of the frame for the text. */
  private textFrame(side: 'left' | 'right', contentFrame: readonly [number, number], reserve: number): readonly [number, number] {
    const [start, end] = contentFrame;
    return side === 'left' ? [Math.min(start + reserve, end), end] : [start, Math.max(end - reserve, start)];
  }

  /** Docked at its end beside text; centred along the frame on its own. */
  private imageX(side: 'left' | 'right', alone: boolean, contentFrame: readonly [number, number], width: number): number {
    const [start, end] = contentFrame;
    if (alone) {
      return start + (end - start - width) / 2;
    }
    return side === 'left' ? start : end - width;
  }

  private extent(
    textLines: readonly LaidOutLine[],
    lines: readonly LineLayout[],
    image: PlacedImage | null,
    contentFrame: readonly [number, number],
  ): readonly [number, number] {
    const spans = textLines.filter((line) => line.width > 0).map((line) => [line.x, line.x + line.width] as const);
    spans.push(...lines.map((line) => [line.x, line.x + line.w] as const));
    if (image !== null) {
      spans.push([image.x, image.x + image.width]);
    }
    if (spans.length === 0) {
      return [contentFrame[0], contentFrame[0]];
    }
    return [Math.min(...spans.map(([start]) => start)), Math.max(...spans.map(([, end]) => end))];
  }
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
