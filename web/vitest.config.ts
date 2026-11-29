import { playwright } from '@vitest/browser-playwright';
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import { repoFileCommands } from './tests/repoFileCommands.ts';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            include: ['src/**/*.test.ts', 'build/**/*.test.ts', 'tests/**/*.test.ts', 'fake-api/**/*.test.ts'],
            exclude: [...configDefaults.exclude, 'src/**/*.browser.test.ts'],
          },
        },
        {
          extends: true,
          test: {
            name: 'browser',
            include: ['src/**/*.browser.test.{ts,tsx}'],
            // Goldens and the contract fixture are rewritten only by the manual `goldens` workflow.
            provide: { updateGoldens: process.env['UPDATE_GOLDENS'] === '1' },
            browser: {
              enabled: true,
              provider: playwright(),
              headless: true,
              // A laptop-sized frame, so the Workbench renders; the phone tests set their own viewport.
              viewport: { width: 1280, height: 800 },
              instances: [{ browser: 'chromium' }],
              commands: repoFileCommands,
            },
          },
        },
      ],
    },
  }),
);
