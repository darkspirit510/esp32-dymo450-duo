import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';
import type { Raster } from '../raster/Raster.ts';

/** What a `POST /api/print` query is built from. */
export interface PrintQueryInput {
  readonly media: Media;
  readonly raster: Pick<Raster, 'bytesPerRow' | 'rows'>;
  readonly copies: number;
  /** Sent for tape only; paper ignores it. */
  readonly tapeType: TapeType;
}
