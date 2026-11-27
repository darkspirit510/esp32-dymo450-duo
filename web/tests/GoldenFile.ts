import { expect, inject } from 'vitest';
import { commands } from 'vitest/browser';

/**
 * A committed file a Browser Mode test must reproduce exactly, such as a PBM golden or the firmware
 * contract fixture. With `UPDATE_GOLDENS=1` (the manual `goldens` workflow) the test writes it instead.
 */
export class GoldenFile {
  constructor(
    /** Relative to the repo root. */
    private readonly path: string,
  ) {}

  async expectBytes(actual: Uint8Array): Promise<void> {
    if (inject('updateGoldens')) {
      await commands.writeRepoFile(this.path, toBase64(actual));
      return;
    }
    const committed = await commands.readRepoFile(this.path);
    if (committed === null) {
      expect.fail(`${this.path} is missing; run the goldens workflow to create it`);
    }
    if (committed !== toBase64(actual)) {
      const actualPath = /\.[^./]+$/.test(this.path) ? this.path.replace(/(\.[^./]+)$/, '.actual$1') : `${this.path}.actual`;
      await commands.writeRepoFile(actualPath, toBase64(actual));
      expect.fail(`${this.path} differs from the output; see ${actualPath}. Run the goldens workflow if the change is intended`);
    }
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
