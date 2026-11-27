import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { firmwareAssets } from './build/firmware-assets-plugin.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

/** `scripts/build-web` passes the Version in; a bare `npm run build` asks git itself. */
function buildVersion(): string {
  const fromEnv = process.env['DYMO_VERSION'];
  if (fromEnv !== undefined && fromEnv !== '') {
    return fromEnv;
  }
  try {
    return execFileSync(`${repoRoot}scripts/version`, { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
}

const version = buildVersion();

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
  },
  plugins: [
    firmwareAssets({
      outFile: `${repoRoot}firmware/components/web_assets/generated/assets.cpp`,
      version,
    }),
  ],
});
