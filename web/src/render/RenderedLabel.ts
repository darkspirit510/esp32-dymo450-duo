import type { Layout } from '../design/Layout.ts';
import type { Media } from '../media/Media.ts';
import type { RasterGeometry } from '../raster/RasterGeometry.ts';

/** A Design drawn at the printer's resolution, ready for `rasterize`. */
export interface RenderedLabel {
  readonly media: Media;
  readonly layout: Layout;
  readonly geometry: RasterGeometry;
  /**
   * In label orientation: x along the Media (`geometry.rows` pixels from `alongStart`),
   * y across it (`geometry.width` pixels from `acrossStart`). Black ink on transparent.
   */
  readonly image: ImageData;
}
