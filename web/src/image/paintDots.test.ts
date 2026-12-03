import { describe, expect, it } from 'vitest';
import { paintDots } from './paintDots.ts';
import { toDots } from './toDots.ts';

describe('paintDots', () => {
  it('paints black dots in the colour, opaque, and leaves white dots transparent', () => {
    const mask = toDots({ width: 2, height: 1, data: Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255]) }, 2, 1, false);

    expect([...paintDots(mask, '#1b4fbf')]).toEqual([0x1b, 0x4f, 0xbf, 255, 0, 0, 0, 0]);
  });
});
