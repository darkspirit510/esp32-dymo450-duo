import type { DotMask } from '../image/DotMask.ts';
import type { DotSize } from '../image/DotSize.ts';
import { toDots } from '../image/toDots.ts';
import type { RgbaImage } from '../raster/rasterize.ts';

/** Dot masks kept per picture, for the sizes an Image and its duplicates are drawn at. */
const KEPT_MASKS = 8;

let nextSerial = 1;

/**
 * The picture an Image holds: decoded pixels, kept in memory for the session only. Duplicates of an Image share
 * it. It writes only a serial number to JSON, so the Draft and edit comparisons never carry the pixels, yet two
 * pictures stay apart.
 */
export class Picture {
  private readonly serial = nextSerial++;
  private readonly masks = new Map<string, DotMask>();

  constructor(
    /** As uploaded, scaled down only when very large. */
    readonly source: RgbaImage,
  ) {}

  /** The picture as printer dots of `size`, sharp or dithered; drawn again only when the size or Photo change. */
  dots(size: DotSize, photo: boolean): DotMask {
    const key = `${size.width}x${size.height}${photo ? 'p' : 's'}`;
    let mask = this.masks.get(key);
    if (mask === undefined) {
      mask = toDots(this.source, size.width, size.height, photo);
      if (this.masks.size >= KEPT_MASKS) {
        this.masks.delete(this.masks.keys().next().value!);
      }
      this.masks.set(key, mask);
    }
    return mask;
  }

  toJSON(): string {
    return `picture-${this.serial}`;
  }
}
