import { alongImageablePoints, dpiOf, mediaDots } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { Design } from './Design.ts';
import type { LaidOutLine } from './LaidOutLine.ts';
import type { FitWarning, Layout } from './Layout.ts';
import type { TextMeasure } from './TextMeasure.ts';

const MM_PER_INCH = 25.4;
const MM_PER_PT = MM_PER_INCH / 72;

/** Every line box is 1.15 em, whatever the font. */
export const LINE_BOX_EM = 1.15;
/** The text frame is the printable band, inset this much at both ends along the Media. */
export const TEXT_FRAME_INSET_MM = 2.6;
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

/**
 * Lays a Design's text out on a Media: the size actually drawn, the tape length, where each line sits,
 * and the fit warnings. Pure: the only outside input is the injected text measurement.
 */
export class FitModel {
  constructor(
    private readonly measurer: TextMeasure,
  ) {}

  layout(design: Design, media: Media): Layout {
    const isTape = media.kind === 'tape';
    const empty = design.text.trim() === '';
    const font = { family: design.font, bold: design.bold, italic: design.italic };
    const texts = design.text.split('\n');
    const metrics = texts.map((line) => this.measurer.measure(line, font));
    const widestEm = empty ? 0 : Math.max(0, ...metrics.map((m) => m.widthEm));
    // Font metrics, taken from every line so an empty line (no ascent on a canvas) can't skew the baseline.
    const ascentEm = Math.max(0, ...metrics.map((m) => m.ascentEm));
    const descentEm = Math.max(0, ...metrics.map((m) => m.descentEm));

    const [x0, , x1] = media.ppd.imageableArea;
    const [alongStart, alongEnd] = alongImageablePoints(media);
    const band = [x0 * MM_PER_PT, x1 * MM_PER_PT] as const;
    const bandHeight = band[1] - band[0];
    const fillsHeightMm = bandHeight / (texts.length * LINE_BOX_EM);
    const chosenMm = design.sizePt * MM_PER_PT;

    const sizeFor = (frameWidth: number): number => {
      const fillsWidthMm = widestEm > 0 ? frameWidth / widestEm : Infinity;
      if (design.fit === 'none') {
        return chosenMm;
      }
      if (design.fit === 'fit') {
        return Math.min(fillsHeightMm, fillsWidthMm);
      }
      return Math.min(chosenMm, fillsHeightMm, fillsWidthMm);
    };

    const endSpace = TAPE_END_PADDING_MM + TEXT_FRAME_INSET_MM;
    // Paper: the frame keeps the larger unprintable end at both ends, so Centre centres on the label.
    const paperEnd = Math.max(alongStart, media.ppd.pageSize[1] - alongEnd) * MM_PER_PT + TEXT_FRAME_INSET_MM;
    let length: number;
    let sizeMm: number;
    let hitMaximum = false;
    if (isTape && design.tapeLength.mode === 'auto') {
      sizeMm = sizeFor(Infinity);
      const wanted = widestEm * sizeMm + 2 * endSpace;
      length = clamp(wanted, TAPE_MIN_MM, TAPE_MAX_MM);
      if (wanted > TAPE_MAX_MM) {
        hitMaximum = true;
        sizeMm = sizeFor(TAPE_MAX_MM - 2 * endSpace);
      }
    } else if (isTape) {
      const asked = design.tapeLength.fixedCm * 10;
      length = Number.isFinite(asked) ? clamp(asked, TAPE_MIN_MM, TAPE_MAX_MM) : TAPE_MIN_MM;
      sizeMm = sizeFor(length - 2 * endSpace);
    } else {
      length = media.ppd.pageSize[1] * MM_PER_PT;
      sizeMm = sizeFor(length - 2 * paperEnd);
    }
    const frame = isTape ? ([endSpace, length - endSpace] as const) : ([paperEnd, length - paperEnd] as const);
    const frameWidth = frame[1] - frame[0];

    const lineHeight = LINE_BOX_EM * sizeMm;
    const blockHeight = texts.length * lineHeight;
    const blockWidth = widestEm * sizeMm;
    const blockTop = this.blockTop(design, band, blockHeight);
    const baselineInBox = (lineHeight - (ascentEm + descentEm) * sizeMm) / 2 + ascentEm * sizeMm;

    const lines: LaidOutLine[] = empty
      ? []
      : texts.map((text, i) => {
          const width = (metrics[i]?.widthEm ?? 0) * sizeMm;
          return {
            text,
            x: this.lineX(design, frame, width, blockWidth),
            width,
            baseline: blockTop + i * lineHeight + baselineInBox,
          };
        });

    const drawnSizePt = Math.round((sizeMm / MM_PER_PT) * 10) / 10;
    const clipped = {
      vertical: !empty && blockHeight > bandHeight + CLIP_TOLERANCE_MM,
      horizontal: !empty && blockWidth > frameWidth + CLIP_TOLERANCE_MM,
    };
    const warnings: FitWarning[] = [];
    if (clipped.vertical || clipped.horizontal) {
      warnings.push('text-clipped');
    }
    if (!empty && drawnSizePt < smallTextLimitPt(media, design.bold)) {
      warnings.push('small-text');
    }
    if (!empty && hitMaximum) {
      warnings.push('tape-maximum');
    }

    return {
      empty,
      lines,
      sizeMm,
      drawnSizePt,
      lineHeight,
      blockWidth,
      blockHeight,
      blockTop,
      band,
      frame,
      length,
      lengthDots: mediaDots(media).pageLength ?? Math.round((length / MM_PER_INCH) * dpiOf(media)),
      clipped,
      warnings,
    };
  }

  private blockTop(design: Design, band: readonly [number, number], blockHeight: number): number {
    if (design.verticalAlign === 'top') {
      return band[0];
    }
    if (design.verticalAlign === 'bottom') {
      return band[1] - blockHeight;
    }
    return band[0] + (band[1] - band[0] - blockHeight) / 2;
  }

  private lineX(design: Design, frame: readonly [number, number], width: number, blockWidth: number): number {
    const frameWidth = frame[1] - frame[0];
    switch (design.horizontalAlign) {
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
