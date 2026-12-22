import { signal } from '@preact/signals';

/** Undo steps kept; older ones are dropped. */
const MAX_STEPS = 200;

/**
 * Undo and Redo for one value, for the session only. Each edit records the value before it as one step, except
 * that edits of the same run (e.g. nudges of one Element, typing in one Text, one drag) share a step until the
 * run is broken.
 */
export class History<T> {
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  private past: T[] = [];
  private future: T[] = [];
  private run: string | null = null;

  /** An edit is about to replace `before`. `run` names the run it belongs to, or `null` for a step of its own. */
  record(before: T, run: string | null): void {
    if (run === null || run !== this.run) {
      this.past.push(before);
      if (this.past.length > MAX_STEPS) {
        this.past.shift();
      }
    }
    this.run = run;
    this.future = [];
    this.update();
  }

  /** The next edit starts a step of its own. */
  breakRun(): void {
    this.run = null;
  }

  /** The value before the last step, or `null` when there is none; `current` can then be redone. */
  undo(current: T): T | null {
    return this.step(this.past, this.future, current);
  }

  /** The value the last Undo went back from, or `null` when there is none. */
  redo(current: T): T | null {
    return this.step(this.future, this.past, current);
  }

  /** Forgets every step. */
  clear(): void {
    this.past = [];
    this.future = [];
    this.run = null;
    this.update();
  }

  private step(from: T[], to: T[], current: T): T | null {
    const value = from.pop();
    if (value === undefined) {
      return null;
    }
    to.push(current);
    this.run = null;
    this.update();
    return value;
  }

  private update(): void {
    this.canUndo.value = this.past.length > 0;
    this.canRedo.value = this.future.length > 0;
  }
}
