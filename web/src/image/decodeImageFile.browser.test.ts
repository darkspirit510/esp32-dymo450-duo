import { describe, expect, it } from 'vitest';
import { decodeImageFile, MAX_DECODED_HEIGHT } from './decodeImageFile.ts';

async function png(width: number, height: number, draw: (context: OffscreenCanvasRenderingContext2D) => void): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('no 2D canvas context');
  }
  draw(context);
  return canvas.convertToBlob({ type: 'image/png' });
}

describe('decodeImageFile', () => {
  it('reads a PNG pixel for pixel', async () => {
    const file = await png(3, 2, (context) => {
      context.fillStyle = '#000';
      context.fillRect(0, 0, 1, 2);
    });

    const image = await decodeImageFile(file);

    expect([image.width, image.height]).toEqual([3, 2]);
    expect([...image.data.slice(0, 4)]).toEqual([0, 0, 0, 255]);
    expect([...image.data.slice(4, 8)]).toEqual([0, 0, 0, 0]);
  });

  it('scales a very tall picture down to the most it can print, keeping its proportions', async () => {
    const image = await decodeImageFile(await png(400, 4000, () => undefined));

    expect([image.width, image.height]).toEqual([Math.round(MAX_DECODED_HEIGHT / 10), MAX_DECODED_HEIGHT]);
  });

  it('draws an SVG large, so it stays sharp at any size', async () => {
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="10" height="10"/></svg>'], {
      type: 'image/svg+xml',
    });

    const image = await decodeImageFile(svg);

    expect([image.width, image.height]).toEqual([2 * MAX_DECODED_HEIGHT, MAX_DECODED_HEIGHT]);
  });

  it('draws an SVG without a size as a square', async () => {
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="5"/></svg>'], { type: 'image/svg+xml' });

    const image = await decodeImageFile(svg);

    expect([image.width, image.height]).toEqual([MAX_DECODED_HEIGHT, MAX_DECODED_HEIGHT]);
  });

  it('rejects a file that is no image', async () => {
    await expect(decodeImageFile(new Blob(['not a picture'], { type: 'image/png' }))).rejects.toThrow();
  });
});
