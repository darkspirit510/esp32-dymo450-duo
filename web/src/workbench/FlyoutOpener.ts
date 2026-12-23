/** Hovering with a mouse opens the flyout after this long. */
const HOVER_MS = 300;
/** Pressing and holding with a finger or pen opens it after this long. */
const HOLD_MS = 450;
/** A finger moving further than this cancels the hold, so the strip still scrolls sideways. */
const HOLD_SLOP_PX = 8;
/** The flyout stays this long after the mouse leaves, so it can move onto the flyout. */
const LEAVE_MS = 200;

/**
 * When a paper Media's Template flyout opens and closes: after hovering about 0.3 s with a mouse, or pressing and
 * holding about 0.45 s with a finger (moving more than 8 px cancels). A plain click or tap still only selects the
 * Media; the click that ends a hold is swallowed. Knows nothing of the DOM: the entry forwards its pointer events.
 */
export class FlyoutOpener {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private holdStart: { readonly x: number; readonly y: number } | null = null;
  private open = false;
  private swallowClick = false;

  constructor(
    private readonly onChange: (open: boolean) => void,
  ) {}

  enter(pointerType: string): void {
    if (pointerType !== 'mouse') {
      return;
    }
    clearTimeout(this.timer);
    if (!this.open) {
      this.timer = setTimeout(() => this.set(true), HOVER_MS);
    }
  }

  leave(pointerType: string): void {
    if (pointerType !== 'mouse') {
      return;
    }
    clearTimeout(this.timer);
    if (this.open) {
      this.timer = setTimeout(() => this.set(false), LEAVE_MS);
    }
  }

  down(pointerType: string, x: number, y: number): void {
    if (pointerType === 'mouse') {
      return;
    }
    clearTimeout(this.timer);
    // A long press may end without a click: a new press starts afresh.
    this.swallowClick = false;
    this.holdStart = { x, y };
    this.timer = setTimeout(() => {
      this.holdStart = null;
      this.swallowClick = true;
      this.set(true);
    }, HOLD_MS);
  }

  move(x: number, y: number): void {
    const start = this.holdStart;
    if (start !== null && Math.hypot(x - start.x, y - start.y) > HOLD_SLOP_PX) {
      this.cancelHold();
    }
  }

  /** The press ended; a hold that hasn't opened the flyout yet is a plain tap. */
  up(): void {
    this.cancelHold();
  }

  /** Whether the click that follows a press should pick the Media; `false` once, after a hold opened the flyout. */
  takeClick(): boolean {
    const passes = !this.swallowClick;
    this.swallowClick = false;
    return passes;
  }

  /** Opens at once, e.g. from the badge. */
  show(): void {
    clearTimeout(this.timer);
    this.holdStart = null;
    this.set(true);
  }

  close(): void {
    clearTimeout(this.timer);
    this.holdStart = null;
    this.set(false);
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private cancelHold(): void {
    if (this.holdStart !== null) {
      clearTimeout(this.timer);
      this.holdStart = null;
    }
  }

  private set(open: boolean): void {
    if (open !== this.open) {
      this.open = open;
      this.onChange(open);
    }
  }
}
