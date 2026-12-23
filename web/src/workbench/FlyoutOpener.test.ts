import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlyoutOpener } from './FlyoutOpener.ts';

describe('FlyoutOpener', () => {
  let open: boolean;
  let opener: FlyoutOpener;

  beforeEach(() => {
    vi.useFakeTimers();
    open = false;
    opener = new FlyoutOpener((shown) => {
      open = shown;
    });
  });

  afterEach(() => {
    opener.dispose();
    vi.useRealTimers();
  });

  describe('with a mouse', () => {
    it('opens after hovering about 0.3 s', () => {
      opener.enter('mouse');

      vi.advanceTimersByTime(299);
      expect(open).toBe(false);
      vi.advanceTimersByTime(1);
      expect(open).toBe(true);
    });

    it('does not open when the pointer leaves sooner', () => {
      opener.enter('mouse');
      vi.advanceTimersByTime(200);
      opener.leave('mouse');

      vi.advanceTimersByTime(1000);
      expect(open).toBe(false);
    });

    it('closes shortly after the pointer leaves, unless it comes back (e.g. onto the flyout)', () => {
      opener.enter('mouse');
      vi.advanceTimersByTime(300);

      opener.leave('mouse');
      opener.enter('mouse');
      vi.advanceTimersByTime(1000);
      expect(open).toBe(true);

      opener.leave('mouse');
      vi.advanceTimersByTime(1000);
      expect(open).toBe(false);
    });

    it('lets a plain click through', () => {
      opener.enter('mouse');
      opener.down('mouse', 0, 0);
      opener.up();

      expect(opener.takeClick()).toBe(true);
    });
  });

  describe('with a finger', () => {
    it('opens after pressing and holding about 0.45 s', () => {
      opener.down('touch', 10, 10);

      vi.advanceTimersByTime(449);
      expect(open).toBe(false);
      vi.advanceTimersByTime(1);
      expect(open).toBe(true);
    });

    it('swallows the click that ends the hold, so the Media is not picked too', () => {
      opener.down('touch', 10, 10);
      vi.advanceTimersByTime(450);
      opener.up();

      expect(opener.takeClick()).toBe(false);
      expect(opener.takeClick()).toBe(true);
    });

    it('lets the next tap through when the browser sent no click after the hold', () => {
      opener.down('touch', 10, 10);
      vi.advanceTimersByTime(450);
      opener.up();
      opener.close();

      opener.down('touch', 10, 10);
      opener.up();

      expect(opener.takeClick()).toBe(true);
    });

    it('lets a short tap through as a plain tap', () => {
      opener.down('touch', 10, 10);
      vi.advanceTimersByTime(200);
      opener.up();
      vi.advanceTimersByTime(1000);

      expect(open).toBe(false);
      expect(opener.takeClick()).toBe(true);
    });

    it('cancels the hold when the finger moves more than 8 px, so the strip still scrolls', () => {
      opener.down('touch', 10, 10);
      opener.move(16, 15);
      vi.advanceTimersByTime(100);
      opener.move(19, 10);

      vi.advanceTimersByTime(1000);
      expect(open).toBe(false);
    });

    it('keeps the hold for moves of up to 8 px', () => {
      opener.down('pen', 10, 10);
      opener.move(18, 10);

      vi.advanceTimersByTime(450);
      expect(open).toBe(true);
    });

    it('ignores hover from a finger', () => {
      opener.enter('touch');

      vi.advanceTimersByTime(1000);
      expect(open).toBe(false);
    });
  });

  it('opens at once from the badge, and closes again when asked', () => {
    opener.show();
    expect(open).toBe(true);

    opener.close();
    expect(open).toBe(false);
  });

  it('closes at once when asked', () => {
    opener.enter('mouse');
    vi.advanceTimersByTime(300);

    opener.close();

    expect(open).toBe(false);
  });
});
