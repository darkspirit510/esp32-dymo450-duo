import type { Layout } from '../design/Layout.ts';
import { mediaDots, pointsToDots } from '../media/dots.ts';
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
  const [, y0, , y1] = media.ppd.imageableArea;
  return { ...across, alongStart: pointsToDots(y0, dpi), rows: pointsToDots(y1 - y0, dpi) };
}
