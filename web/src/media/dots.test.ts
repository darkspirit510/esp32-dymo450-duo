import { describe, expect, it } from 'vitest';
import { MEDIA } from './catalogue.ts';
import { mediaDots } from './dots.ts';
import type { Media } from './Media.ts';

function byId(id: Media['id']): Media {
  const media = MEDIA.find((entry) => entry.id === id);
  if (media === undefined) {
    throw new Error(`no Media ${id}`);
  }
  return media;
}

describe('mediaDots', () => {
  it('gives 12 mm tape a 9.0 mm printable band of 64 dots at 180 dpi', () => {
    expect(mediaDots(byId('tape-12'))).toEqual({ dpi: 180, bandStart: 11, band: 64 });
  });

  // Worked by hand: (x1 - x0) pt / 72 * dpi, and x0 the same way. Paper adds the page length.
  it.each([
    ['tape-6', { dpi: 180, bandStart: 4, band: 36 }],
    ['tape-9', { dpi: 180, bandStart: 7, band: 50 }],
    ['tape-12', { dpi: 180, bandStart: 11, band: 64 }],
    ['tape-19', { dpi: 180, bandStart: 18, band: 100 }],
    ['tape-24', { dpi: 180, bandStart: 21, band: 128 }],
    ['paper-28x89', { dpi: 300, bandStart: 18, band: 299, pageLength: 1050 }],
    ['paper-36x89', { dpi: 300, bandStart: 18, band: 392, pageLength: 1050 }],
    ['paper-25x54', { dpi: 300, bandStart: 17, band: 271, pageLength: 642 }],
    ['paper-54x101', { dpi: 300, bandStart: 18, band: 608, pageLength: 1192 }],
    ['paper-59x102', { dpi: 300, bandStart: 17, band: 665, pageLength: 1200 }],
    ['paper-59x190', { dpi: 300, bandStart: 17, band: 665, pageLength: 2246 }],
    ['paper-51x89', { dpi: 300, bandStart: 36, band: 552, pageLength: 1050 }],
  ] as const)('%s', (id, expected) => {
    expect(mediaDots(byId(id))).toEqual(expected);
  });

  it('covers every catalogue entry above', () => {
    expect(MEDIA).toHaveLength(12);
  });

  it('keeps every band within the print head width: 128 dots on tape, 672 on paper', () => {
    for (const media of MEDIA) {
      expect(mediaDots(media).band).toBeLessThanOrEqual(media.kind === 'tape' ? 128 : 672);
    }
  });
});
