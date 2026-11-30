import { TAPE_END_PADDING_MM } from '../design/FitModel.ts';
import { alongImageablePoints, dpiOf } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import { rasterGeometry } from '../raster/geometry.ts';
import type { RasterGeometry } from '../raster/RasterGeometry.ts';
import { cssFont } from '../render/cssFont.ts';

const MM_PER_INCH = 25.4;
const MM_PER_POINT = MM_PER_INCH / 72;
/** A Test pattern on tape is 6 cm long, end padding included. */
export const TEST_PATTERN_TAPE_MM = 60;
/** Scale ticks every 0.5 mm. */
const TICK_MM = 0.5;
/** How far the paper's along scale reaches each way from the middle of the label. */
const ALONG_SCALE_MM = 8;

/** A Test pattern drawn at the printer's resolution, ready for `rasterize`, like a rendered Design. */
export interface RenderedTestPattern {
  readonly media: Media;
  readonly geometry: RasterGeometry;
  /** In label orientation: x along the Media from `alongStart`, y across it from `acrossStart`. */
  readonly image: ImageData;
}

/**
 * The Test pattern for a Media, read off to find its Calibration offset. In label orientation (x along the
 * Media, y across it):
 * - a centre line along the middle of the Media;
 * - a scale across the printable band, ticks every 0.5 mm, numbered in mm from the centre line, "+" upwards;
 * - "F↑ +" in the top corner at the leading end: up is the "+" side, the head's higher dots, which a positive
 *   across offset moves the print towards. The upright F also shows the printer's bit order and mirroring;
 * - on paper, a scale along the feed near the top edge, numbered from the middle of the label, "+" towards
 *   the trailing end (a positive along offset adds blank leading rows).
 * Folded in half lengthwise (and, on paper, crosswise), the Media shows the correction at the fold.
 */
export function renderTestPattern(media: Media): RenderedTestPattern {
  const dpi = dpiOf(media);
  const px = dpi / MM_PER_INCH;
  const lengthMm = media.kind === 'tape' ? TEST_PATTERN_TAPE_MM : media.ppd.pageSize[1] * MM_PER_POINT;
  const geometry = rasterGeometry(media, { lengthDots: Math.round(lengthMm * px) });
  const context = new OffscreenCanvas(geometry.rows, geometry.width).getContext('2d', { willReadFrequently: true });
  if (context === null) {
    throw new Error('no 2D canvas context');
  }
  context.fillStyle = '#000';

  // Positions in mm on the Media: `along` from its leading edge, `across` from its PPD x origin (the top).
  const x = (along: number) => along * px - geometry.alongStart;
  const y = (across: number) => across * px - geometry.acrossStart;
  /** A rectangle snapped to whole dots, so it prints solid. */
  const rect = (along: number, across: number, alongMm: number, acrossMm: number) => {
    context.fillRect(Math.round(x(along)), Math.round(y(across)), Math.max(1, Math.round(alongMm * px)), Math.max(1, Math.round(acrossMm * px)));
  };
  const line = Math.max(1, Math.round(0.2 * px)) / px;

  const [bandTop, bandBottom] = [media.ppd.imageableArea[0] * MM_PER_POINT, media.ppd.imageableArea[2] * MM_PER_POINT];
  const centre = (media.ppd.pageSize[0] * MM_PER_POINT) / 2;
  const [imageableStart, imageableEnd] = alongImageablePoints(media);
  const [start, end] =
    media.kind === 'tape'
      ? [TAPE_END_PADDING_MM, TEST_PATTERN_TAPE_MM - TAPE_END_PADDING_MM]
      : [imageableStart * MM_PER_POINT, imageableEnd * MM_PER_POINT];
  const inset = 0.3;
  const top = bandTop + inset;
  const bottom = bandBottom - inset;
  const markerMm = Math.min(2.5, 0.35 * (bandBottom - bandTop));
  const fontMm = Math.min(1.6, 0.3 * (bandBottom - bandTop));
  context.font = cssFont({ family: 'Arimo', bold: false, italic: false }, fontMm * px);
  context.textBaseline = 'middle';

  // The centre line.
  rect(start + inset, centre - line / 2, end - start - 2 * inset, line);

  // The "F↑ +" marker in the top corner at the leading end.
  const left = start + 0.8;
  const h = markerMm;
  rect(left, top, 0.18 * h, h);
  rect(left, top, 0.6 * h, 0.18 * h);
  rect(left, top + 0.42 * h, 0.45 * h, 0.16 * h);
  const arrow = left + 0.9 * h;
  rect(arrow + 0.2 * h, top + 0.35 * h, 0.14 * h, 0.65 * h);
  context.beginPath();
  context.moveTo(x(arrow), y(top + 0.45 * h));
  context.lineTo(x(arrow + 0.27 * h), y(top));
  context.lineTo(x(arrow + 0.54 * h), y(top + 0.45 * h));
  context.closePath();
  context.fill();
  plus(rect, arrow + 0.9 * h, top + 0.2 * h, 0.6 * h);

  /**
   * A signed number in mm, vertically centred on `across`. The minus is a drawn bar: the font's hyphen is too
   * thin to survive 180 dpi.
   */
  const number = (value: number, along: number, across: number, align: 'left' | 'right' | 'center') => {
    const text = value > 0 ? `+${value}` : String(Math.abs(value));
    const minus = value < 0 ? 0.5 * fontMm : 0;
    const width = context.measureText(text).width / px + minus;
    const left = align === 'left' ? along : align === 'right' ? along - width : along - width / 2;
    if (value < 0) {
      const bar = Math.max(line, 0.12 * fontMm);
      rect(left, across - bar / 2, 0.38 * fontMm, bar);
    }
    context.fillText(text, x(left + minus), y(across));
  };
  context.textAlign = 'left';

  // The scale across, numbered in mm from the centre line (itself 0): even values right of it, odd ones left.
  const scaleAt = media.kind === 'tape' ? (start + end) / 2 : start + (end - start) / 4;
  rect(scaleAt, top, line, bottom - top);
  const steps = Math.floor((centre - top) / TICK_MM + 1e-9);
  for (let step = -Math.floor((bottom - centre) / TICK_MM + 1e-9); step <= steps; step++) {
    const value = step * TICK_MM;
    const across = centre - value;
    const whole = step % 2 === 0;
    rect(scaleAt, across - line / 2, whole ? 1.2 : 0.6, line);
    const fits = across - 0.5 * fontMm >= bandTop && across + 0.5 * fontMm <= bandBottom;
    if (whole && value !== 0 && fits) {
      const even = (step / 2) % 2 === 0;
      number(value, even ? scaleAt + 1.5 : scaleAt - 0.3, across, even ? 'left' : 'right');
    }
  }

  // On paper, the scale along near the top edge, from the middle of the label: "+" towards the trailing end.
  // Numbered every 2 mm, on two staggered rows.
  if (media.kind === 'paper') {
    const middle = lengthMm / 2;
    const base = top + markerMm + 1;
    const from = Math.max(start + inset, middle - ALONG_SCALE_MM);
    const to = Math.min(end - inset, middle + ALONG_SCALE_MM);
    rect(from, base, to - from, line);
    for (let step = Math.ceil((from - middle) / TICK_MM - 1e-9); middle + step * TICK_MM <= to + 1e-9; step++) {
      const along = middle + step * TICK_MM;
      const whole = step % 2 === 0;
      rect(along - line / 2, base, line, step === 0 ? 2 : whole ? 1.2 : 0.6);
      if (step % 4 === 0) {
        const row = step % 8 === 0 ? 0 : 1;
        number(step * TICK_MM, along, base + 2.8 + row * 1.1 * fontMm, 'center');
      }
    }
    plus(rect, to + 0.6, base - 0.5, 1.2);
  }

  return { media, geometry, image: context.getImageData(0, 0, geometry.rows, geometry.width) };
}

/** A "+" of `size` mm drawn from rectangles, its top-left corner at (`along`, `across`). */
function plus(rect: (along: number, across: number, alongMm: number, acrossMm: number) => void, along: number, across: number, size: number): void {
  const bar = 0.3 * size;
  rect(along, across + (size - bar) / 2, size, bar);
  rect(along + (size - bar) / 2, across, bar, size);
}
