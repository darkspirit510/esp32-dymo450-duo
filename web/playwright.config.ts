import { defineConfig, devices } from '@playwright/test';

const port = 5173;
/** iPad 13": 1032 × 1376 CSS px. */
const ipad = { browserName: 'chromium', hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: process.env['CI'] !== undefined && process.env['CI'] !== '',
  reporter: 'list',
  // One dev server runs one fake ESP32, so the flows take turns; each resets the fake first.
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'en-GB',
  },
  projects: [
    { name: 'ipad-landscape', use: { ...ipad, viewport: { width: 1376, height: 1032 } } },
    { name: 'ipad-portrait', use: { ...ipad, viewport: { width: 1032, height: 1376 } } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // The dev server without DYMO_DEVICE serves the fake ESP32 API.
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: { DYMO_DEVICE: '' },
  },
});
