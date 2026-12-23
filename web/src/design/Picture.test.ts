import { describe, expect, it } from 'vitest';
import { Picture } from './Picture.ts';

/** 2 × 1 pixels: black, then white. */
function source() {
  return { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]) };
}

describe('Picture', () => {
  it('draws its pixels as printer dots at the size asked', () => {
    const dots = new Picture(source()).dots({ width: 4, height: 2 }, false);

    expect([dots.width, dots.height]).toEqual([4, 2]);
    expect([...dots.dots]).toEqual([1, 1, 0, 0, 1, 1, 0, 0]);
  });

  it('draws the dots again only when the size or Photo change', () => {
    const picture = new Picture(source());
    const dots = picture.dots({ width: 4, height: 2 }, false);

    expect(picture.dots({ width: 4, height: 2 }, false)).toBe(dots);
    expect(picture.dots({ width: 4, height: 2 }, true)).not.toBe(dots);
    expect(picture.dots({ width: 2, height: 1 }, false)).not.toBe(dots);
  });

  it('never writes its pixels to JSON, but tells two pictures apart there', () => {
    const one = new Picture(source());
    const other = new Picture(source());

    expect(JSON.stringify({ picture: one })).not.toContain('data');
    expect(JSON.stringify(one)).not.toBe(JSON.stringify(other));
  });
});
