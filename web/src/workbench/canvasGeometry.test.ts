import { describe, expect, it } from 'vitest';
import { canvasScale, PHONE_CANVAS, rulerTicks } from './canvasGeometry.ts';

describe('rulerTicks', () => {
  it('ticks every mm and numbers every cm from 0 at the label edge when zoomed in', () => {
    const ticks = rulerTicks(40, 5);

    expect(ticks.map((tick) => tick.mm)).toEqual(Array.from({ length: 41 }, (_, mm) => mm));
    expect(ticks.filter((tick) => tick.label !== null).map((tick) => [tick.mm, tick.label])).toEqual([
      [0, '0'],
      [10, '1'],
      [20, '2'],
      [30, '3'],
      [40, '4'],
    ]);
    expect(ticks.find((tick) => tick.mm === 5)?.kind).toBe('half');
    expect(ticks.find((tick) => tick.mm === 7)?.kind).toBe('minor');
    expect(ticks.find((tick) => tick.mm === 30)).toEqual({ mm: 30, px: 150, kind: 'major', label: '3' });
  });

  it('thins ticks and numbers out as the zoom shrinks', () => {
    const ticks = rulerTicks(200, 1);

    expect(ticks.map((tick) => tick.mm).slice(0, 4)).toEqual([0, 5, 10, 15]);
    expect(ticks.filter((tick) => tick.label !== null).map((tick) => tick.label)).toEqual(['0', '5', '10', '15', '20']);
  });

  it('shows only whole cm on a very long tape', () => {
    const ticks = rulerTicks(3000, 0.3);

    expect(ticks.slice(0, 3).map((tick) => tick.mm)).toEqual([0, 10, 20]);
    expect(ticks.filter((tick) => tick.label !== null).slice(0, 3).map((tick) => tick.label)).toEqual(['0', '10', '20']);
  });
});

describe('canvasScale', () => {
  it('fits the whole label into the work area', () => {
    // A 28 × 89 mm label in a 600 × 400 px area: the length limits it, 520 px / 89 mm.
    expect(canvasScale(89, 28, 600, 400)).toBeCloseTo(520 / 89, 5);
  });

  it('keeps a long tape tall enough to type on, so it scrolls sideways', () => {
    const scale = canvasScale(1000, 12, 1000, 400);

    expect(scale * 12).toBeCloseTo(96, 5);
    expect(scale * 1000).toBeGreaterThan(1000);
  });

  it('never zooms in beyond 10 px per mm', () => {
    expect(canvasScale(40, 12, 3000, 2000)).toBe(10);
  });

  it('fits a short 6 mm tape across a phone, with less room around it and a lower minimum height', () => {
    // 4 cm of 6 mm tape in a 368 px wide phone work area (390 px minus the rulers).
    const scale = canvasScale(40, 6, 368, 500, PHONE_CANVAS);

    expect(scale * 40).toBeLessThanOrEqual(368 - 2 * PHONE_CANVAS.paddingPx);
    expect(scale * 6).toBeGreaterThanOrEqual(PHONE_CANVAS.minAcrossPx);
  });

  it('still keeps a long tape tall enough to type on a phone', () => {
    expect(canvasScale(1000, 12, 368, 500, PHONE_CANVAS) * 12).toBeCloseTo(PHONE_CANVAS.minAcrossPx, 5);
  });

  it('still gives a usable scale for an area not measured yet', () => {
    expect(canvasScale(40, 12, 0, 0)).toBeGreaterThan(0);
  });
});
