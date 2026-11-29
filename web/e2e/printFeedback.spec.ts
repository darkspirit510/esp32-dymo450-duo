import { expect, test, type APIRequestContext } from '@playwright/test';
import { typeLabel } from './designer.ts';

/*
 * Print feedback against the fake ESP32 API: the tape waiting dialog with Cancel, seen from two open
 * devices, and a device that goes offline, on every viewport including the phone. Each flow resets
 * the dev server's fake first.
 */

test.beforeEach(async ({ request }) => {
  await request.post('/__fake/reset');
});

function script(request: APIRequestContext, scenario: string) {
  return request.post('/__fake/scenario', { data: { scenario } });
}

test('waiting for media: every open device shows the dialog, and Cancel clears it everywhere', async ({ page, context, request }, testInfo) => {
  await script(request, 'no-cassette');
  await page.goto('/');
  await typeLabel(page, testInfo, 'Test');
  await expect(page.getByRole('status')).toContainText('No tape cassette');
  await page.getByRole('button', { name: 'Print', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Insert tape' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Once inserted, print will start.');

  const other = await context.newPage();
  await other.goto('/');
  const otherDialog = other.getByRole('dialog', { name: 'Insert tape' });
  await expect(otherDialog).toBeVisible();
  await otherDialog.getByRole('button', { name: 'Cancel' }).click();

  await expect(otherDialog).toBeHidden();
  await expect(dialog).toBeHidden();
  // Only the device that sent the job learns how it ended.
  await expect(page.getByRole('alert')).toContainText('Cancelled: 0 of 1 printed');
  await expect(other.getByRole('alert')).toBeHidden();
  await page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click();
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
});

test('device offline: Print is greyed out with the reason, and comes back with the device', async ({ page, request }, testInfo) => {
  await page.goto('/');
  await typeLabel(page, testInfo, 'Test');
  const print = page.getByRole('button', { name: 'Print', exact: true });
  await expect(print).toBeEnabled();

  await script(request, 'offline');

  await expect(page.getByRole('status')).toContainText('Device offline', { timeout: 10_000 });
  await expect(page.getByRole('contentinfo').getByText('Device offline').last()).toBeVisible();
  await expect(print).toBeDisabled();

  await script(request, 'ready');

  await expect(page.getByRole('status')).toContainText('Ready', { timeout: 10_000 });
  await expect(print).toBeEnabled();
});
