import { expect, test } from '@playwright/test';
import { onPhone, pickMedia, typeLabel } from './designer.ts';

/*
 * The core path against the fake ESP32 API, on iPad landscape, iPad portrait, laptop, and phone
 * portrait and landscape. The dev server's fake records every job it accepts (`GET /__fake/jobs`).
 */

test.beforeEach(async ({ request }) => {
  await request.post('/__fake/reset');
});

test('pick Media, type and print', async ({ page, request }, testInfo) => {
  await page.goto('/');
  await expect(page).toHaveTitle('DYMO Label Designer');

  await pickMedia(page, testInfo, /^12 mm tape/);
  await typeLabel(page, testInfo, 'Test');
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
  test.skip(onPhone(testInfo), 'phones get the phone layout');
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
  // The toolbar is two rows on these screens, Add and arrange above the context group, and the page itself never scrolls sideways.
  expect(toolbar.height).toBeLessThan(120);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeInViewport();
});

test('lays the phone out for the viewport', async ({ page }, testInfo) => {
  test.skip(!onPhone(testInfo), 'larger screens keep the Workbench');
  await page.goto('/');
  const viewport = page.viewportSize();
  const media = await page.getByRole('button', { name: /^Media:/ }).boundingBox();
  const label = await page.getByRole('textbox', { name: 'Label text' }).boundingBox();
  const print = await page.getByRole('button', { name: 'Print', exact: true }).boundingBox();
  if (viewport === null || media === null || label === null || print === null) {
    throw new Error('layout not measurable');
  }

  await expect(page.getByRole('complementary', { name: 'Media' })).toHaveCount(0);
  await expect(page.getByRole('toolbar')).toHaveCount(0);
  expect(media.y).toBeLessThan(label.y);
  if (testInfo.project.name === 'phone-landscape') {
    // The Format side panel on the right, with a full-width Print at its foot.
    await expect(page.getByRole('region', { name: 'Format' })).toBeInViewport();
    expect(print.x).toBeGreaterThan(label.x + label.width);
    expect(print.width).toBeGreaterThan(250);
  } else {
    // The bottom bar under the label, no sheet open.
    await expect(page.getByRole('region', { name: 'Format' })).toHaveCount(0);
    expect(print.y).toBeGreaterThan(label.y + label.height);
  }
  expect(print.y + print.height).toBeLessThanOrEqual(viewport.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
});

test('keeps the toolbar height whatever is selected', async ({ page }, testInfo) => {
  test.skip(onPhone(testInfo), 'phones have no toolbar');
  await page.goto('/');
  await pickMedia(page, testInfo, /^Address/);
  const toolbar = page.getByRole('toolbar');
  const height = async () => (await toolbar.boundingBox())?.height;
  const empty = await height();

  // The selected Element's controls take the toolbar's second row, so the canvas below never jumps.
  await page.getByRole('button', { name: 'Add text' }).click();
  expect(await height()).toBe(empty);
  await page.getByRole('button', { name: 'Add a line' }).click();
  expect(await height()).toBe(empty);
  await page.getByRole('button', { name: 'Add a QR code' }).click();
  expect(await height()).toBe(empty);
});
