import type { Media } from '../media/Media.ts';
import type { VerticalAlign } from './Design.ts';
import type { LaidOutLine } from './LaidOutLine.ts';
import type { LineMetrics } from './LineMetrics.ts';
import type { TextElement } from './TextElement.ts';
import type { TextLayout } from './TextLayout.ts';
import type { TextMeasure } from './TextMeasure.ts';
import type { TextRoom } from './TextRoom.ts';
import { templateField } from '../templates/catalogue.ts';

const MM_PER_PT = 25.4 / 72;

/** Every line box is 1.15 em, whatever the font. */
export const LINE_BOX_EM = 1.15;
/** Below these sizes strokes are under 2 dots and may break up. */
const SMALL_TEXT_PT = { tapeRegular: 9, tapeBold: 6, paper: 5.5 };
/** Overflow smaller than this isn't reported as clipping. */
export const CLIP_TOLERANCE_MM = 0.05;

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
 * The per-Element fit of a Text: the size it is drawn at in the room the label-level layout gives it (by its fit
 * mode), where each line sits (by its alignment), and whether it is clipped or too small. Pure: the only outside
 * input is the injected text measurement.
 */
export class TextFit {
  constructor(
    private readonly measurer: TextMeasure,
  ) {}

  fit(element: TextElement, room: TextRoom, media: Media): TextLayout {
    const text = this.measure(element);
    return this.place(text, this.sizeFor(text, room.band[1] - room.band[0], room.fitWidth), room.frame, room.band, media);
  }

  private measure(element: TextElement): MeasuredText {
    // The label-level layout puts in untouched prefills; `null` left over draws nothing.
    const content = element.text ?? '';
    const empty = content.trim() === '';
    const font = { family: element.font, bold: element.bold, italic: element.italic };
    const texts = content.split('\n');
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

  /** The size a Text is drawn at in a box `boxHeight` tall, where Fit may use `fitWidth`. */
  private sizeFor(text: MeasuredText, boxHeight: number, fitWidth: number): number {
    const fillsHeightMm = boxHeight / (text.texts.length * LINE_BOX_EM);
    const chosenMm = text.element.sizePt * MM_PER_PT;
    // With no room left beside the Image the text can't fit at all: it keeps its size and is clipped.
    const fillsWidthMm = text.widestEm > 0 && fitWidth > 0 ? fitWidth / text.widestEm : Infinity;
    if (text.element.fit === 'none') {
      return chosenMm;
    }
    if (text.element.fit === 'fit') {
      return Math.min(fillsHeightMm, fillsWidthMm);
    }
    // A Template Field may set a floor; below it the text is clipped. Other Texts have none, so legacy prints stay.
    const floorPt = text.element.field === undefined ? undefined : templateField(text.element.field)?.minSizePt;
    const floorMm = floorPt === undefined ? 0 : floorPt * MM_PER_PT;
    return Math.min(chosenMm, Math.max(floorMm, Math.min(fillsHeightMm, fillsWidthMm)));
  }

  /** A Text at `sizeMm` in its box: `frame` along the Media, `band` across it. */
  private place(text: MeasuredText, sizeMm: number, frame: readonly [number, number], band: readonly [number, number], media: Media): TextLayout {
    const { element, empty } = text;
    const frameWidth = frame[1] - frame[0];
    const lineHeight = LINE_BOX_EM * sizeMm;
    const blockHeight = text.texts.length * lineHeight;
    const blockWidth = text.widestEm * sizeMm;
    const blockTop = blockTopIn(element.verticalAlign, band, blockHeight);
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

/** Where a block `blockHeight` tall starts across `band` by a vertical alignment. */
export function blockTopIn(verticalAlign: VerticalAlign, band: readonly [number, number], blockHeight: number): number {
  if (verticalAlign === 'top') {
    return band[0];
  }
  if (verticalAlign === 'bottom') {
    return band[1] - blockHeight;
  }
  return band[0] + (band[1] - band[0] - blockHeight) / 2;
}

function smallTextLimitPt(media: Media, bold: boolean): number {
  if (media.kind === 'paper') {
    return SMALL_TEXT_PT.paper;
  }
  return bold ? SMALL_TEXT_PT.tapeBold : SMALL_TEXT_PT.tapeRegular;
}
