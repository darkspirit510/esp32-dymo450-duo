import type { Design } from '../design/Design.ts';
import type { DesignImage } from '../design/DesignImage.ts';
import { FitModel } from '../design/FitModel.ts';
import type { LineLayout } from '../design/LineLayout.ts';
import type { TextElement } from '../design/TextElement.ts';
import type { TextLayout } from '../design/TextLayout.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import { paintDots } from '../image/paintDots.ts';
import { toDots } from '../image/toDots.ts';
import type { Media } from '../media/Media.ts';
import { rasterGeometry } from '../raster/geometry.ts';
import { CanvasTextMeasure } from './CanvasTextMeasure.ts';
import { cssFont } from './cssFont.ts';
import type { RenderedLabel } from './RenderedLabel.ts';

const MM_PER_INCH = 25.4;
/** Underline centre below the baseline and its thickness, in em: Arimo's (Arial's) `post` table, 217 and 150 of 2048. */
const UNDERLINE_OFFSET_EM = 217 / 2048;
const UNDERLINE_THICKNESS_EM = 150 / 2048;

let sharedMeasure: TextMeasure | undefined;

/**
 * Draws a Design on a Media at the printer's resolution: 180 dpi over the whole tape length,
 * 300 dpi over the paper's imageable area, so the raster is the Printable area and nothing outside it prints.
 * Its Elements are laid out by the FitModel and painted in list order, last on top. The docked Image, until
 * Images become Elements, is drawn first, dot for dot at its place, clipped at the frame. The bundled fonts
 * must be loaded first.
 */
export function render(design: Design, media: Media, options: { readonly measure?: TextMeasure; readonly image?: DesignImage | null } = {}): RenderedLabel {
  const image = options.image ?? null;
  const layout = new FitModel(options.measure ?? (sharedMeasure ??= new CanvasTextMeasure())).layout(design, media, image);
  const geometry = rasterGeometry(media, layout);
  const context = new OffscreenCanvas(geometry.rows, geometry.width).getContext('2d', { willReadFrequently: true });
  if (context === null) {
    throw new Error('no 2D canvas context');
  }

  const pxPerMm = geometry.dpi / MM_PER_INCH;
  const x = (mm: number) => mm * pxPerMm - geometry.alongStart;
  const y = (mm: number) => mm * pxPerMm - geometry.acrossStart;

  if (image !== null && layout.image !== null) {
    const placed = layout.image;
    const mask = toDots(image.source, placed.widthDots, placed.heightDots, image.photo);
    const dots = new OffscreenCanvas(mask.width, mask.height);
    dots.getContext('2d')?.putImageData(new ImageData(paintDots(mask, '#000000'), mask.width, mask.height), 0, 0);
    context.save();
    context.beginPath();
    context.rect(x(layout.contentFrame[0]), 0, (layout.contentFrame[1] - layout.contentFrame[0]) * pxPerMm, geometry.width);
    context.clip();
    // On whole dots, so every pixel of the Image prints as the same block of dots.
    context.drawImage(dots, Math.round(x(placed.x)), Math.round(y(placed.y)));
    context.restore();
  }

  const texts = new Map(layout.texts.map((laidOut) => [laidOut.id, laidOut]));
  const lines = new Map(layout.lines.map((laidOut) => [laidOut.id, laidOut]));
  // In list order, last on top.
  for (const element of design.elements) {
    if (element.kind === 'text') {
      const laidOut = texts.get(element.id);
      if (laidOut !== undefined && !laidOut.empty) {
        drawText(context, element, laidOut, x, y, pxPerMm);
      }
    } else if (element.kind === 'line') {
      const laidOut = lines.get(element.id);
      if (laidOut !== undefined) {
        drawLine(context, laidOut, x, y, pxPerMm);
      }
    }
  }

  return { media, layout, geometry, image: context.getImageData(0, 0, geometry.rows, geometry.width) };
}

/** Turns mm along (`x`) or across (`y`) the Media into canvas pixels. */
type ToPx = (mm: number) => number;

/**
 * A Text clipped at its box (a frame-following one at the text frame), underlined here (canvas has no
 * underline). Plain Text paints only its black dots; inverted Text paints its whole box black, snapped to whole
 * dots, and its text white, knocking out what lies below.
 */
function drawText(context: OffscreenCanvasRenderingContext2D, text: TextElement, laidOut: TextLayout, x: ToPx, y: ToPx, pxPerMm: number): void {
  context.save();
  context.beginPath();
  if (text.invert) {
    const left = Math.round(x(laidOut.frame[0]));
    const top = Math.round(y(laidOut.band[0]));
    const box = [left, top, Math.round(x(laidOut.frame[1])) - left, Math.round(y(laidOut.band[1])) - top] as const;
    context.rect(...box);
    context.clip();
    context.fillStyle = '#000';
    context.fillRect(...box);
    context.fillStyle = '#fff';
  } else {
    context.rect(x(laidOut.frame[0]), y(laidOut.band[0]), (laidOut.frame[1] - laidOut.frame[0]) * pxPerMm, (laidOut.band[1] - laidOut.band[0]) * pxPerMm);
    context.clip();
    context.fillStyle = '#000';
  }
  context.textBaseline = 'alphabetic';
  context.font = cssFont({ family: text.font, bold: text.bold, italic: text.italic }, laidOut.sizeMm * pxPerMm);

  const underlineHeight = Math.max(1, Math.round(UNDERLINE_THICKNESS_EM * laidOut.sizeMm * pxPerMm));
  for (const line of laidOut.lines) {
    context.fillText(line.text, x(line.x), y(line.baseline));
    if (text.underline) {
      // Snapped to whole dots, so a thin underline prints as a solid line rather than two grey ones.
      const centre = y(line.baseline + UNDERLINE_OFFSET_EM * laidOut.sizeMm);
      // As wide as the glyphs drawn at this size, which can differ by a dot from the FitModel's scaled width.
      const drawnWidth = context.measureText(line.text).width;
      context.fillRect(x(line.x), Math.round(centre - underlineHeight / 2), drawnWidth, underlineHeight);
    }
  }
  context.restore();
}

/** A Line on whole dots: its length between its ends, its thickness at least one dot, centred on its box, dashed as the layout says. */
function drawLine(context: OffscreenCanvasRenderingContext2D, line: LineLayout, x: ToPx, y: ToPx, pxPerMm: number): void {
  const horizontal = line.orientation === 'horizontal';
  const [along, across] = horizontal ? [x, y] : [y, x];
  const [start, length, side, thickness] = horizontal ? [line.x, line.w, line.y, line.h] : [line.y, line.h, line.x, line.w];
  const from = Math.round(along(start));
  const to = Math.round(along(start + length));
  const t = Math.max(1, Math.round(thickness * pxPerMm));
  const edge = Math.round(across(side + thickness / 2) - t / 2);
  // Dashes and gaps at least one dot each.
  const mmToDots = (mm: number) => Math.max(1, Math.round(mm * pxPerMm));
  const [ink, gap] = line.dash === null ? [to - from, 0] : [mmToDots(line.dash[0]), mmToDots(line.dash[1])];
  context.fillStyle = '#000';
  for (let at = from; at < to; at += ink + gap) {
    const run = Math.min(ink, to - at);
    if (horizontal) {
      context.fillRect(at, edge, run, t);
    } else {
      context.fillRect(edge, at, t, run);
    }
  }
}
