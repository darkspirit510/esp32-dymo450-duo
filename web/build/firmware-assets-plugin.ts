import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';
import { budgetViolations, embedAssets, renderAssetTableCpp } from './asset-table.ts';
import type { BuiltFile } from './BuiltFile.ts';

interface FirmwareAssetsOptions {
  /** Where the generated `assets.cpp` goes. */
  outFile: string;
  version: string;
}

/** After `vite build`, turns `dist/` into the firmware asset table and enforces the flash budget. */
export function firmwareAssets(options: FirmwareAssetsOptions): Plugin {
  let outDir = '';
  return {
    name: 'dymo-firmware-assets',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const assets = embedAssets(await readTree(outDir));
      const violations = budgetViolations(assets);
      if (violations.length > 0) {
        throw new Error(`Flash budget exceeded: ${violations.join('; ')}`);
      }
      await mkdir(dirname(options.outFile), { recursive: true });
      await writeFile(options.outFile, renderAssetTableCpp(assets, options.version));
    },
  };
}

async function readTree(root: string): Promise<BuiltFile[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());
  return Promise.all(
    files.map(async (entry) => {
      const full = join(entry.parentPath, entry.name);
      return { path: relative(root, full).split(sep).join('/'), bytes: new Uint8Array(await readFile(full)) };
    }),
  );
}
