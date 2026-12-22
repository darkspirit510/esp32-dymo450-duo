import { imageDotSize } from '../image/imageDotSize.ts';
import { alongImageablePoints, dpiOf, mediaDots } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { Design, VerticalAlign } from './Design.ts';
import type { DesignImage } from './DesignImage.ts';
import type { LaidOutLine } from './LaidOutLine.ts';
import type { LineMetrics } from './LineMetrics.ts';
import type { FitWarning, Layout } from './Layout.ts';
import type { PlacedImage } from './PlacedImage.ts';
import type { TextElement } from './TextElement.ts';
import type { TextLayout } from './TextLayout.ts';
import type { TextMeasure } from './TextMeasure.ts';

const MM_PER_INCH = 25.4;
const MM_PER_PT = MM_PER_INCH / 72;

/** Every line box is 1.15 em, whatever the font. */
export const LINE_BOX_EM = 1.15;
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

/** Below these sizes strokes are under 2 dots and may break up. */
const SMALL_TEXT_PT = { tapeRegular: 9, tapeBold: 6, paper: 5.5 };
/** Overflow smaller than this isn't reported as clipping. */
const CLIP_TOLERANCE_MM = 0.05;

/** A Text's lines as measured, before a size is chosen. */
interface MeasuredText {
  readonly element: TextElement;
  readonly empty: boolean;
  readonly texts: readonly string[];
  readonly metrics: readonly LineMetrics[];
  readonly widestEm: number;
  readonly ascentEm: number;
  readonly descentEm: number;
}

/**
 * Lays a Design's Elements out on a Media: the label-level layout (tape length, extent, warnings) and, for each
 * Text, the size actually drawn and where each line sits. A frame-following Text (`box: null`) fills the text
 * frame, which on Auto length tape hugs its widest line; a Text with a box is fitted inside it. Until Images
 * become Elements, the session's one docked Image takes its end of the text frame. Pure: the only outside input
 * is the injected text measurement.
 */
export class FitModel {
  constructor(
    private readonly measurer: TextMeasure,
  ) {}

  layout(design: Design, media: Media, image: DesignImage | null = null): Layout {
    const isTape = media.kind === 'tape';
    const measured = design.elements.filter((element) => element.kind === 'text').map((text) => this.measure(text));
    const following = measured.filter((text) => text.element.box === null);
    // The docked Image's gap is kept only beside frame-following text.
    const empty = following.every((text) => text.empty);

    const [x0, , x1] = media.ppd.imageableArea;
    const [alongStart, alongEnd] = alongImageablePoints(media);
    const band = [x0 * MM_PER_PT, x1 * MM_PER_PT] as const;
    const bandHeight = band[1] - band[0];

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
    // The frame-following Texts' sizes for a frame width (unlimited on Auto length tape).
    const followingSizes = (frameWidth: number) => following.map((text) => this.sizeFor(text, bandHeight, frameWidth));
    let length: number;
    let sizes: number[];
    let hitMaximum = false;
    if (isTape && design.tapeLength.mode === 'auto') {
      sizes = followingSizes(Infinity);
      const widest = Math.max(0, ...following.map((text, i) => text.widestEm * (sizes[i] ?? 0)));
      const wanted = widest + reserve + 2 * endSpace;
      length = clamp(wanted, TAPE_MIN_MM, TAPE_MAX_MM);
      if (wanted > TAPE_MAX_MM) {
        hitMaximum = true;
        sizes = followingSizes(TAPE_MAX_MM - 2 * endSpace - reserve);
      }
    } else if (isTape) {
      const asked = design.tapeLength.fixedCm * 10;
      length = Number.isFinite(asked) ? clamp(asked, TAPE_MIN_MM, TAPE_MAX_MM) : TAPE_MIN_MM;
      sizes = followingSizes(length - 2 * endSpace - reserve);
    } else {
      length = media.ppd.pageSize[1] * MM_PER_PT;
      sizes = followingSizes(length - 2 * paperEnd - reserve);
    }
    const contentFrame = isTape ? ([endSpace, length - endSpace] as const) : ([paperEnd, length - paperEnd] as const);
    const frame = this.textFrame(image?.side ?? 'left', contentFrame, reserve);

    const texts = measured.map((text) => {
      const box = text.element.box;
      if (box === null) {
        return this.place(text, sizes[following.indexOf(text)] ?? 0, frame, band, media);
      }
      const boxFrame = [box.x, box.x + box.w] as const;
      const boxBand = [box.y, box.y + box.h] as const;
      return this.place(text, this.sizeFor(text, box.h, box.w), boxFrame, boxBand, media);
    });

    // Across, the Image follows the first frame-following Text's vertical alignment.
    const imageAlign = following[0]?.element.verticalAlign ?? 'middle';
    const placedImage: PlacedImage | null =
      imageDots === null
        ? null
        : {
            x: this.imageX(image?.side ?? 'left', empty, contentFrame, imageWidth),
            y: this.blockTop(imageAlign, band, imageHeight),
            width: imageWidth,
            height: imageHeight,
            widthDots: imageDots.width,
            heightDots: imageDots.height,
            clipped: imageWidth > contentFrame[1] - contentFrame[0] + CLIP_TOLERANCE_MM,
          };

    const warnings: FitWarning[] = [];
    if (placedImage?.clipped === true) {
      warnings.push('image-clipped');
    }
    if (texts.some((text) => text.clipped.vertical || text.clipped.horizontal)) {
      warnings.push('text-clipped');
    }
    if (texts.some((text) => text.small)) {
      warnings.push('small-text');
    }
    if (!empty && hitMaximum) {
      warnings.push('tape-maximum');
    }

    return {
      empty: texts.every((text) => text.empty) && image === null,
      texts,
      band,
      contentFrame,
      image: placedImage,
      extent: this.extent(
        texts.flatMap((text) => text.lines),
        placedImage,
        contentFrame,
      ),
      length,
      lengthDots: dots.pageLength ?? Math.round((length / MM_PER_INCH) * dpiOf(media)),
      warnings,
    };
  }

  private measure(element: TextElement): MeasuredText {
    const empty = element.text.trim() === '';
    const font = { family: element.font, bold: element.bold, italic: element.italic };
    const texts = element.text.split('\n');
    const metrics = texts.map((line) => this.measurer.measure(line, font));
    return {
      element,
      empty,
      texts,
      metrics,
      widestEm: empty ? 0 : Math.max(0, ...metrics.map((m) => m.widthEm)),
      // Font metrics, taken from every line so an empty line (no ascent on a canvas) can't skew the baseline.
      ascentEm: Math.max(0, ...metrics.map((m) => m.ascentEm)),
      descentEm: Math.max(0, ...metrics.map((m) => m.descentEm)),
    };
  }

  /** The size a Text is drawn at in a box `boxHeight` tall and `frameWidth` wide. */
  private sizeFor(text: MeasuredText, boxHeight: number, frameWidth: number): number {
    const fillsHeightMm = boxHeight / (text.texts.length * LINE_BOX_EM);
    const chosenMm = text.element.sizePt * MM_PER_PT;
    // With no room left beside the Image the text can't fit at all: it keeps its size and is clipped.
    const fillsWidthMm = text.widestEm > 0 && frameWidth > 0 ? frameWidth / text.widestEm : Infinity;
    if (text.element.fit === 'none') {
      return chosenMm;
    }
    if (text.element.fit === 'fit') {
      return Math.min(fillsHeightMm, fillsWidthMm);
    }
    return Math.min(chosenMm, fillsHeightMm, fillsWidthMm);
  }

  /** A Text at `sizeMm` in its box: `frame` along the Media, `band` across it. */
  private place(text: MeasuredText, sizeMm: number, frame: readonly [number, number], band: readonly [number, number], media: Media): TextLayout {
    const { element, empty } = text;
    const frameWidth = frame[1] - frame[0];
    const lineHeight = LINE_BOX_EM * sizeMm;
    const blockHeight = text.texts.length * lineHeight;
    const blockWidth = text.widestEm * sizeMm;
    const blockTop = this.blockTop(element.verticalAlign, band, blockHeight);
    const baselineInBox = (lineHeight - (text.ascentEm + text.descentEm) * sizeMm) / 2 + text.ascentEm * sizeMm;

    const lines: LaidOutLine[] = empty
      ? []
      : text.texts.map((line, i) => {
          const width = (text.metrics[i]?.widthEm ?? 0) * sizeMm;
          return {
            text: line,
            x: this.lineX(element, frame, width, blockWidth),
            width,
            baseline: blockTop + i * lineHeight + baselineInBox,
          };
        });

    const drawnSizePt = Math.round((sizeMm / MM_PER_PT) * 10) / 10;
    return {
      id: element.id,
      empty,
      lines,
      sizeMm,
      drawnSizePt,
      lineHeight,
      blockWidth,
      blockHeight,
      blockTop,
      frame,
      band,
      clipped: {
        vertical: !empty && blockHeight > band[1] - band[0] + CLIP_TOLERANCE_MM,
        horizontal: !empty && blockWidth > frameWidth + CLIP_TOLERANCE_MM,
      },
      small: !empty && drawnSizePt < smallTextLimitPt(media, element.bold),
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

  private extent(lines: readonly LaidOutLine[], image: PlacedImage | null, contentFrame: readonly [number, number]): readonly [number, number] {
    const spans = lines.filter((line) => line.width > 0).map((line) => [line.x, line.x + line.width] as const);
    if (image !== null) {
      spans.push([image.x, image.x + image.width]);
    }
    if (spans.length === 0) {
      return [contentFrame[0], contentFrame[0]];
    }
    return [Math.min(...spans.map(([start]) => start)), Math.max(...spans.map(([, end]) => end))];
  }

  private blockTop(verticalAlign: VerticalAlign, band: readonly [number, number], blockHeight: number): number {
    if (verticalAlign === 'top') {
      return band[0];
    }
    if (verticalAlign === 'bottom') {
      return band[1] - blockHeight;
    }
    return band[0] + (band[1] - band[0] - blockHeight) / 2;
  }

  private lineX(text: TextElement, frame: readonly [number, number], width: number, blockWidth: number): number {
    const frameWidth = frame[1] - frame[0];
    switch (text.horizontalAlign) {
      case 'left':
        return frame[0];
      case 'right':
        return frame[1] - width;
      case 'center-block':
        return frame[0] + (frameWidth - blockWidth) / 2;
      case 'center':
        return frame[0] + (frameWidth - width) / 2;
    }
  }
}

function smallTextLimitPt(media: Media, bold: boolean): number {
  if (media.kind === 'paper') {
    return SMALL_TEXT_PT.paper;
  }
  return bold ? SMALL_TEXT_PT.tapeBold : SMALL_TEXT_PT.tapeRegular;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
