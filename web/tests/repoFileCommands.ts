import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowserCommand } from 'vitest/node';

/*
 * Browser Mode commands that read and write committed test files: the rasterizer goldens and the
 * firmware contract fixture. They run in Node, so the browser can reach `firmware/` outside the
 * Vite root. Paths are relative to the repo root and limited to the folders below.
 */

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const WRITABLE = ['web/src/render/goldens/', 'firmware/components/http/host_test/fixtures/'];

function resolveInRepo(path: string): string {
  const absolute = resolve(repoRoot, path);
  const inRepo = relative(repoRoot, absolute).replaceAll('\\', '/');
  if (!WRITABLE.some((folder) => inRepo.startsWith(folder))) {
    throw new Error(`${path} is outside the golden and fixture folders`);
  }
  return absolute;
}

/** The file's bytes as base64, or `null` when it doesn't exist. */
const readRepoFile: BrowserCommand<[path: string]> = async (_context, path) => {
  try {
    return (await readFile(resolveInRepo(path))).toString('base64');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
};

const writeRepoFile: BrowserCommand<[path: string, base64: string]> = async (_context, path, base64) => {
  const absolute = resolveInRepo(path);
  await mkdir(dirname(absolute), { recursive: true });
  await writeFile(absolute, Buffer.from(base64, 'base64'));
};

/** Typed for the browser side in `BrowserCommands.d.ts`. */
export const repoFileCommands = { readRepoFile, writeRepoFile };
