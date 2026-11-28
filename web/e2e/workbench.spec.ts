import { expect, test } from '@playwright/test';

/*
 * The core path against the fake ESP32 API, on iPad landscape, iPad portrait and laptop.
 * The dev server's fake records every job it accepts (`GET /__fake/jobs`).
 */

test.beforeEach(async ({ request }) => {
  await request.post('/__fake/reset');
});

test('pick Media, type and print', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('DYMO Label Designer');

  await page.getByRole('button', { name: /^12 mm tape/ }).click();
  await page.getByRole('textbox', { name: 'Label text' }).fill('Test');
  await expect(page.getByRole('status')).toContainText('Tape printer');
  await expect(page.getByRole('status')).toContainText('Ready');
  await page.getByRole('button', { name: 'More copies' }).click();
  await expect(page.getByText('2 labels will be printed.')).toBeVisible();
  await page.getByRole('button', { name: 'Print', exact: true }).click();

  await expect
    .poll(async () => (await request.get('/__fake/jobs')).json())
    .toEqual([{ query: { printer: 'tape', bytesPerRow: '8', rows: '283', copies: '2', media: 'tape-12', tapeType: '0' }, bytes: 8 * 283 }]);
  // The job runs, then the printer is free again.
  await expect(page.getByRole('status')).toContainText('Ready', { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
});

test('lays the Workbench out for the viewport', async ({ page }, testInfo) => {
  await page.goto('/');
  const viewport = page.viewportSize();
  const picker = await page.getByRole('complementary', { name: 'Media' }).boundingBox();
  const toolbar = await page.getByRole('toolbar').boundingBox();
  if (viewport === null || picker === null || toolbar === null) {
    throw new Error('layout not measurable');
  }

  if (testInfo.project.name === 'ipad-portrait') {
    // A strip of thumbnails under the top bar, above the toolbar.
    expect(picker.width).toBeCloseTo(viewport.width, 0);
    expect(picker.y + picker.height).toBeLessThanOrEqual(toolbar.y + 1);
  } else {
    // A sidebar left of the toolbar and canvas.
    expect(picker.x).toBe(0);
    expect(picker.x + picker.width).toBeLessThanOrEqual(toolbar.x + 1);
  }
  // The toolbar stays one row on these screens, and the page itself never scrolls sideways.
  expect(toolbar.height).toBeLessThan(70);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeInViewport();
});
