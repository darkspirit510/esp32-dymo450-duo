import { describe, expect, it } from 'vitest';
import { mediaById } from '../media/catalogue.ts';
import { duplicateBox, newImage, newLine, newText } from './newElements.ts';
import { NEW_TEXT_FORMAT } from './newDesign.ts';

const ADDRESS = mediaById('paper-28x89');
const TAPE = mediaById('tape-12');
// Printable areas as the layout gives them: the address label, and 12 mm tape 40 mm long.
const paperArea = { x: 5.842, y: 1.524, w: 81.534, h: 25.315 };
const smallArea = { x: 1, y: 1, w: 20, h: 6 };
const tapeArea = { x: 0, y: 1.4845, w: 40, h: 9.031 };

describe('newText', () => {
  it('lands 40 × 10 mm centred in the printable area on paper, unlocked, with the New Design defaults and auto width off', () => {
    const text = newText('e2', { media: ADDRESS, printableArea: paperArea, boxes: [] });

    expect(text).toEqual({ id: 'e2', kind: 'text', locked: false, ...NEW_TEXT_FORMAT, autoWidth: false, box: expect.any(Object) });
    expect(text.box!.w).toBe(40);
    expect(text.box!.h).toBe(10);
    expect(text.box!.x).toBeCloseTo(26.609);
    expect(text.box!.y).toBeCloseTo(9.1815);
  });

  it('is capped to a small printable area', () => {
    expect(newText('e2', { media: ADDRESS, printableArea: smallArea, boxes: [] }).box).toEqual(smallArea);
  });

  it('on tape fills the band 2 mm after the right-most Element, with auto width on', () => {
    const text = newText('e3', { media: TAPE, printableArea: tapeArea, boxes: [{ x: 12, y: 2, w: 30, h: 5 }, { x: 5, y: 2, w: 10, h: 5 }] });

    expect(text.autoWidth).toBe(true);
    expect(text.box).toEqual({ x: 44, y: 1.4845, w: 40, h: 9.031 });
  });

  it('on empty tape starts after the 10.5 mm lead-in', () => {
    expect(newText('e1', { media: TAPE, printableArea: tapeArea, boxes: [] }).box?.x).toBe(10.5);
  });
});

describe('newLine', () => {
  it('is a solid horizontal 30 × 0.5 mm Line centred in the printable area on paper', () => {
    const line = newLine('e2', { media: ADDRESS, printableArea: paperArea, boxes: [] });

    expect(line).toEqual({ id: 'e2', kind: 'line', locked: false, orientation: 'horizontal', style: 'solid', box: expect.any(Object) });
    expect(line.box.w).toBe(30);
    expect(line.box.h).toBe(0.5);
    expect(line.box.x).toBeCloseTo(31.609);
    expect(line.box.y).toBeCloseTo(13.9315);
  });

  it('on tape is 30 mm long after the right-most Element, centred across the band', () => {
    const line = newLine('e2', { media: TAPE, printableArea: tapeArea, boxes: [{ x: 10.5, y: 2, w: 20, h: 5 }] });

    expect(line.box.x).toBe(32.5);
    expect(line.box.y).toBeCloseTo(5.75);
    expect(line.box.w).toBe(30);
    expect(line.box.h).toBe(0.5);
  });
});

describe('newImage', () => {
  // A 3 : 1 picture.
  const picture = { width: 30, height: 10 };

  it('lands centred in the printable area on paper, 20 mm tall at its picture\'s aspect ratio, unlocked and sharp', () => {
    const image = newImage('e2', picture, { media: ADDRESS, printableArea: paperArea, boxes: [] });

    expect(image).toEqual({ id: 'e2', kind: 'image', locked: false, photo: false, box: expect.any(Object) });
    expect(image.box.w).toBeCloseTo(60);
    expect(image.box.h).toBeCloseTo(20);
    expect(image.box.x).toBeCloseTo(16.609);
    expect(image.box.y).toBeCloseTo(4.1815);
  });

  it('is scaled down, keeping its aspect ratio, to a small printable area', () => {
    // 12 mm wide holds the 3 : 1 picture only 4 mm tall.
    const narrow = { x: 1, y: 1, w: 12, h: 6 };
    const image = newImage('e2', picture, { media: ADDRESS, printableArea: narrow, boxes: [] });

    expect(image.box).toEqual({ x: 1, y: 2, w: 12, h: 4 });
  });

  it('on tape fills the band 2 mm after the right-most Element, at its aspect ratio', () => {
    const image = newImage('e3', picture, { media: TAPE, printableArea: tapeArea, boxes: [{ x: 10.5, y: 2, w: 20, h: 5 }] });

    expect(image.box).toEqual({ x: 32.5, y: 1.4845, w: expect.closeTo(27.093), h: 9.031 });
  });
});

describe('duplicateBox', () => {
  it('goes 2 mm right and down on paper', () => {
    expect(duplicateBox({ x: 10, y: 5, w: 20, h: 5 }, { media: ADDRESS, printableArea: paperArea, boxes: [] })).toEqual({ x: 12, y: 7, w: 20, h: 5 });
  });

  it('is clamped into the printable area on paper', () => {
    const box = duplicateBox({ x: 60, y: 20, w: 27, h: 6 }, { media: ADDRESS, printableArea: paperArea, boxes: [] });

    expect(box.x + box.w).toBeCloseTo(87.376);
    expect(box.y + box.h).toBeCloseTo(26.839);
  });

  it('is appended on tape, keeping its place across', () => {
    const original = { x: 10.5, y: 3, w: 20, h: 4 };

    expect(duplicateBox(original, { media: TAPE, printableArea: tapeArea, boxes: [original] })).toEqual({ x: 32.5, y: 3, w: 20, h: 4 });
  });
});
