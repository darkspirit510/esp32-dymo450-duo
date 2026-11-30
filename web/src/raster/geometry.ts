import type { Layout } from '../design/Layout.ts';
import { alongImageablePoints, mediaDots, pointsToDots } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { RasterGeometry } from './RasterGeometry.ts';

/**
 * The raster for a Media: across, the printable band; along, the whole tape length
 * (end padding included) or the paper's imageable area.
 */
export function rasterGeometry(media: Media, layout: Pick<Layout, 'lengthDots'>): RasterGeometry {
  const { dpi, bandStart, band } = mediaDots(media);
  const across = { dpi, acrossStart: bandStart, width: band };
  if (media.kind === 'tape') {
    return { ...across, alongStart: 0, rows: layout.lengthDots };
  }
  const [start, end] = alongImageablePoints(media);
  return { ...across, alongStart: pointsToDots(start, dpi), rows: pointsToDots(end - start, dpi) };
}
