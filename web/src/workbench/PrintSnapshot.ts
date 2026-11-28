import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';

/**
 * What a Print job sent: the packed rows taken when Print was pressed, with their geometry, Media,
 * Tape type and copies. Retry re-sends it, so a retried job prints what failed, not what is on screen now.
 */
export interface PrintSnapshot {
  readonly media: Media;
  readonly tapeType: TapeType;
  readonly raster: { readonly bytesPerRow: number; readonly rows: number };
  readonly rows: Uint8Array;
  readonly copies: number;
}
