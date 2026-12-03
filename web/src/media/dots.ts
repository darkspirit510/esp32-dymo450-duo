import type { Media } from './Media.ts';
import type { MediaDots } from './MediaDots.ts';

const POINTS_PER_INCH = 72;

/** The printer resolution for a Media: 300 dpi paper, 180 dpi tape. */
export function dpiOf(media: Media): MediaDots['dpi'] {
  return media.kind === 'paper' ? 300 : 180;
}

/** PPD points (1/72 in) to whole printer dots. Every dot value derived from the PPD rounds this way. */
export function pointsToDots(points: number, dpi: MediaDots['dpi']): number {
  return Math.round((points / POINTS_PER_INCH) * dpi);
}

/**
 * The paper's imageable area along the page, in points from the leading edge (the end fed first).
 * PPD `*ImageableArea` is PostScript `llx lly urx ury`, with y counted up from the far end, so the leading
 * blank is `pageLength − ury`. On the real 450 Duo nothing prints in that first 9.5 mm of a business card.
 */
export function alongImageablePoints(media: Media): readonly [number, number] {
  const [, y0, , y1] = media.ppd.imageableArea;
  const page = media.ppd.pageSize[1];
  return [page - y1, page - y0];
}

/** The printable band across a Media, in mm: the tallest an Image can be. */
export function bandMm(media: Media): number {
  const [x0, , x1] = media.ppd.imageableArea;
  return ((x1 - x0) / POINTS_PER_INCH) * 25.4;
}

/** Derives a Media's band (and, for paper, page length) in dots from its PPD points. */
export function mediaDots(media: Media): MediaDots {
  const dpi = dpiOf(media);
  const toDots = (points: number) => pointsToDots(points, dpi);
  const [x0, , x1] = media.ppd.imageableArea;
  const across = { dpi, bandStart: toDots(x0), band: toDots(x1 - x0) };
  if (media.kind === 'tape') {
    return across;
  }
  return { ...across, pageLength: toDots(media.ppd.pageSize[1]) };
}
