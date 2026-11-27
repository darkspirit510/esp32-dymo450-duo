import { Raster } from './Raster.ts';

/** The RGBA pixels a renderer drew, as in `ImageData`. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** A pixel composited over white paper prints black when it is darker than this (0–255). */
const BLACK_BELOW = 128;

/**
 * Turns a rendered label into feed-order 1-bit rows. The image is in label orientation:
 * x along the Media from its leading edge, y across it. The raster is that image turned a quarter
 * clockwise: row r is image column x = r, and dot 0 (leftmost on the head) is the image's bottom row.
 * So a PBM of the raster, turned back a quarter anticlockwise, reads like the label.
 */
export function rasterize(image: RgbaImage): Raster {
  const raster = Raster.blank(image.height, image.width);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      const red = image.data[i] ?? 255;
      const green = image.data[i + 1] ?? 255;
      const blue = image.data[i + 2] ?? 255;
      const alpha = image.data[i + 3] ?? 0;
      const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
      const onPaper = 255 - (alpha / 255) * (255 - luminance);
      if (onPaper < BLACK_BELOW) {
        raster.setBlack(x, image.height - 1 - y);
      }
    }
  }
  return raster;
}
