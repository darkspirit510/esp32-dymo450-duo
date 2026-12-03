import type { RgbaImage } from '../raster/rasterize.ts';

export const IMAGE_SIDES = ['left', 'right'] as const;
export type ImageSide = (typeof IMAGE_SIDES)[number];

/**
 * The Image of a Design: one picture docked at one end of the Media, beside the text. It lives only
 * in memory for the session; the Draft never keeps it.
 */
export interface DesignImage {
  /** The decoded pixels, as uploaded (scaled down only when very large). */
  readonly source: RgbaImage;
  /** The end of the Media it docks to; the text takes the rest of the frame. */
  readonly side: ImageSide;
  /** The chosen height across the Media. It is drawn at most as tall as the printable band. */
  readonly heightMm: number;
  /** Dithered like a photo instead of cut sharply into black and white. */
  readonly photo: boolean;
}
