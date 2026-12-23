import { expect, test } from '@playwright/test';
import { onPhone } from './designer.ts';

/*
 * Applying a Template and filling it in against the fake ESP32 API, on the Workbench viewports. The phone offers
 * no Templates. Dummy values only.
 */

test.beforeEach(async ({ request }) => {
  await request.post('/__fake/reset');
});

test('apply the Filament spools Template, fill it in and print', async ({ page, request }, testInfo) => {
  test.skip(onPhone(testInfo), 'the phone offers no Templates');
  await page.goto('/');

  await page.getByRole('button', { name: 'Templates for Shipping' }).click();
  await page.getByRole('menu', { name: 'Templates for Shipping' }).getByRole('menuitem', { name: 'Filament spools (2 per label)' }).click();
  await expect(page.getByRole('button', { name: 'Shipping · 54 × 101 mm' })).toHaveAttribute('aria-pressed', 'true');
  // An untouched Template prints nothing, though its cut Line and captions would.
  await expect(page.getByText('Nothing to print: fill in the label or add something')).toBeVisible();

  // Material is the first Text; Enter goes on to Colour.
  const text = page.getByRole('textbox', { name: 'Label text' });
  await text.fill('PLA');
  await text.press('Enter');
  await expect(page.getByRole('toolbar').getByText('Colour · e.g. Red')).toBeVisible();
  await page.getByRole('textbox', { name: 'Label text' }).fill('Red');

  await expect(page.getByText('1 label will be printed.')).toBeVisible();
  await page.getByRole('button', { name: 'Print', exact: true }).click();

  await expect
    .poll(async () => ((await (await request.get('/__fake/jobs')).json()) as { query: Record<string, string> }[]).map((job) => job.query['media']))
    .toEqual(['paper-54x101']);
});
