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
