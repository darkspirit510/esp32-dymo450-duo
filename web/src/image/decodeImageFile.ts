import type { RgbaImage } from '../raster/rasterize.ts';

/**
 * The tallest picture kept, in pixels: more than any printable band has dots (the widest paper band is
 * about 640 dots at 300 dpi), so nothing is lost; larger pictures are scaled down to it.
 */
export const MAX_DECODED_HEIGHT = 1024;
const MAX_DECODED_WIDTH = 8192;

/**
 * Reads a picked file (PNG, JPEG, WebP, SVG or anything else the browser decodes) into pixels.
 * A bitmap keeps its own pixels unless it is very large; an SVG is drawn `MAX_DECODED_HEIGHT` tall,
 * in the proportions of its size or `viewBox`, or square without either. Rejects what it can't read.
 */
export async function decodeImageFile(file: Blob): Promise<RgbaImage> {
  const svg = file.type === 'image/svg+xml' ? sizedSvg(await file.text()) : null;
  const url = URL.createObjectURL(svg === null ? file : new Blob([svg.text], { type: 'image/svg+xml' }));
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const natural = svg ?? { width: picture.naturalWidth, height: picture.naturalHeight };
    if (natural.width === 0 || natural.height === 0) {
      throw new Error('image without a size');
    }
    const scale = Math.min(1, MAX_DECODED_HEIGHT / natural.height, MAX_DECODED_WIDTH / natural.width);
    const width = Math.max(1, Math.round(natural.width * scale));
    const height = Math.max(1, Math.round(natural.height * scale));
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    if (context === null) {
      throw new Error('no 2D canvas context');
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, 0, 0, width, height);
    return { width, height, data: context.getImageData(0, 0, width, height).data };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The SVG with an explicit pixel size, `MAX_DECODED_HEIGHT` tall, so it draws large and sharp. */
function sizedSvg(text: string): { text: string; width: number; height: number } {
  const document = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = document.documentElement;
  if (root.nodeName !== 'svg') {
    throw new Error('not an SVG');
  }
  const width = Number.parseFloat(root.getAttribute('width') ?? '');
  const height = Number.parseFloat(root.getAttribute('height') ?? '');
  const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  let ratio = 1;
  if (width > 0 && height > 0) {
    ratio = width / height;
    if (!root.hasAttribute('viewBox')) {
      // Scales the drawing with the new size instead of cropping it.
      root.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
  } else if (viewBox.length === 4 && (viewBox[2] ?? 0) > 0 && (viewBox[3] ?? 0) > 0) {
    ratio = (viewBox[2] ?? 1) / (viewBox[3] ?? 1);
  }
  const outHeight = Math.min(MAX_DECODED_HEIGHT, Math.round(MAX_DECODED_WIDTH / ratio));
  const outWidth = Math.max(1, Math.min(MAX_DECODED_WIDTH, Math.round(outHeight * ratio)));
  root.setAttribute('width', String(outWidth));
  root.setAttribute('height', String(outHeight));
  return { text: new XMLSerializer().serializeToString(document), width: outWidth, height: outHeight };
}
