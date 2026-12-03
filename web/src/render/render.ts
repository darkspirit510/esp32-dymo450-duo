import type { Design } from '../design/Design.ts';
import { FitModel } from '../design/FitModel.ts';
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
 * 300 dpi over the paper's imageable area. Text and Image are laid out by the FitModel. The Image is
 * drawn dot for dot at its place, clipped at the frame; text is clipped at the text frame and
 * underlined here (canvas has no underline). The bundled fonts must be loaded first.
 */
export function render(design: Design, media: Media, measure?: TextMeasure): RenderedLabel {
  const layout = new FitModel(measure ?? (sharedMeasure ??= new CanvasTextMeasure())).layout(design, media);
  const geometry = rasterGeometry(media, layout);
  const context = new OffscreenCanvas(geometry.rows, geometry.width).getContext('2d', { willReadFrequently: true });
  if (context === null) {
    throw new Error('no 2D canvas context');
  }

  const pxPerMm = geometry.dpi / MM_PER_INCH;
  const x = (mm: number) => mm * pxPerMm - geometry.alongStart;
  const y = (mm: number) => mm * pxPerMm - geometry.acrossStart;

  if (design.image !== null && layout.image !== null) {
    const placed = layout.image;
    const mask = toDots(design.image.source, placed.widthDots, placed.heightDots, design.image.photo);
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

  context.beginPath();
  context.rect(x(layout.frame[0]), y(layout.band[0]), (layout.frame[1] - layout.frame[0]) * pxPerMm, (layout.band[1] - layout.band[0]) * pxPerMm);
  context.clip();
  context.fillStyle = '#000';
  context.textBaseline = 'alphabetic';
  context.font = cssFont({ family: design.font, bold: design.bold, italic: design.italic }, layout.sizeMm * pxPerMm);

  const underlineHeight = Math.max(1, Math.round(UNDERLINE_THICKNESS_EM * layout.sizeMm * pxPerMm));
  for (const line of layout.lines) {
    context.fillText(line.text, x(line.x), y(line.baseline));
    if (design.underline) {
      // Snapped to whole dots, so a thin underline prints as a solid line rather than two grey ones.
      const centre = y(line.baseline + UNDERLINE_OFFSET_EM * layout.sizeMm);
      // As wide as the glyphs drawn at this size, which can differ by a dot from the FitModel's scaled width.
      const drawnWidth = context.measureText(line.text).width;
      context.fillRect(x(line.x), Math.round(centre - underlineHeight / 2), drawnWidth, underlineHeight);
    }
  }

  return { media, layout, geometry, image: context.getImageData(0, 0, geometry.rows, geometry.width) };
}
