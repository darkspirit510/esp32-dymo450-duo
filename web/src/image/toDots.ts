import type { RgbaImage } from '../raster/rasterize.ts';
import type { DotMask } from './DotMask.ts';

/** A pixel composited over white paper prints black when it is darker than this (0–255), as text does. */
const BLACK_BELOW = 128;

/**
 * Draws an image on `width × height` printer dots. Each dot takes the average of the pixels it covers,
 * composited over white paper, so a whole-multiple enlargement copies pixels exactly and a reduction
 * averages them. A sharp image then prints each dot black below half grey; a photo is dithered
 * (Floyd–Steinberg), since the printer has no grey.
 */
export function toDots(source: RgbaImage, width: number, height: number, photo: boolean): DotMask {
  const greys = resample(source, width, height);
  const dots = photo ? dither(greys, width, height) : threshold(greys);
  return {
    width,
    height,
    dots,
    isBlack: (x, y) => dots[y * width + x] === 1,
  };
}

/** The paper brightness (0 black – 255 white) of each dot, averaged over the source pixels it covers. */
function resample(source: RgbaImage, width: number, height: number): Float32Array {
  const columns = coverage(source.width, width);
  const rows = coverage(source.height, height);
  const greys = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let weights = 0;
      for (const [sourceY, weightY] of rows[y] ?? []) {
        for (const [sourceX, weightX] of columns[x] ?? []) {
          const weight = weightX * weightY;
          sum += weight * onPaper(source, sourceX, sourceY);
          weights += weight;
        }
      }
      greys[y * width + x] = weights > 0 ? sum / weights : 255;
    }
  }
  return greys;
}

/** For each of `to` cells, the `from` cells it overlaps and by how much. */
function coverage(from: number, to: number): (readonly [index: number, weight: number])[][] {
  const step = from / to;
  return Array.from({ length: to }, (_, cell) => {
    const start = cell * step;
    const end = start + step;
    const covered: (readonly [number, number])[] = [];
    for (let index = Math.floor(start); index < Math.min(from, Math.ceil(end)); index++) {
      const weight = Math.min(end, index + 1) - Math.max(start, index);
      if (weight > 1e-9) {
        covered.push([index, weight]);
      }
    }
    return covered;
  });
}

function onPaper(source: RgbaImage, x: number, y: number): number {
  const i = (y * source.width + x) * 4;
  const red = source.data[i] ?? 255;
  const green = source.data[i + 1] ?? 255;
  const blue = source.data[i + 2] ?? 255;
  const alpha = source.data[i + 3] ?? 0;
  const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
  return 255 - (alpha / 255) * (255 - luminance);
}

function threshold(greys: Float32Array): Uint8Array {
  return Uint8Array.from(greys, (grey) => (grey < BLACK_BELOW ? 1 : 0));
}

function dither(greys: Float32Array, width: number, height: number): Uint8Array {
  const dots = new Uint8Array(width * height);
  const spread = (x: number, y: number, error: number) => {
    if (x >= 0 && x < width && y < height) {
      greys[y * width + x] = (greys[y * width + x] ?? 0) + error;
    }
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grey = greys[y * width + x] ?? 255;
      const black = grey < BLACK_BELOW;
      dots[y * width + x] = black ? 1 : 0;
      const error = grey - (black ? 0 : 255);
      spread(x + 1, y, (error * 7) / 16);
      spread(x - 1, y + 1, (error * 3) / 16);
      spread(x, y + 1, (error * 5) / 16);
      spread(x + 1, y + 1, error / 16);
    }
  }
  return dots;
}
