/**
 * localStorage with every access wrapped: a blocked, full or missing storage reads as empty
 * and drops writes, so the page falls back to its defaults instead of breaking.
 */
export class SafeStorage {
  constructor(
    /** A getter, since merely reading `window.localStorage` can throw. */
    private readonly storage: () => Storage,
  ) {}

  get(key: string): string | null {
    try {
      return this.storage().getItem(key);
    } catch {
      return null;
    }
  }

  set(key: string, value: string): void {
    try {
      this.storage().setItem(key, value);
    } catch {
      // Blocked or full: the value lives for this page only.
    }
  }
}
