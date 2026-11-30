import { expect, test } from '@playwright/test';
import { pickMedia, typeLabel } from './designer.ts';

/*
 * The Device clock and Diagnostics against the dev server's fake ESP32: NTP sync shows in Settings → Device,
 * and the Diagnostics sub-view follows a print in its Job history and Device log.
 */

test.beforeEach(async ({ request }) => {
  await request.post('/__fake/reset');
});

test('the Time row follows the device clock from browser time to NTP', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const device = page.getByRole('region', { name: 'Device' });
  await expect(device.getByText('From browser')).toBeVisible();

  await request.post('/__fake/ntp-sync', { data: { time: Date.now() } });
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();

  await expect(device.getByText(/^Synced via NTP \(pool\.ntp\.org\)/)).toBeVisible();
});

test('a print shows up in the Job history and the Device log', async ({ page }, testInfo) => {
  await page.goto('/');
  await pickMedia(page, testInfo, /^12 mm tape/);
  await typeLabel(page, testInfo, 'Test');
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeEnabled({ timeout: 10_000 });

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Device log and Job history' }).click();
  const view = page.getByRole('region', { name: 'Diagnostics' });

  await expect(view.getByText('Power on')).toBeVisible();
  await expect(view.getByRole('table', { name: 'Job history' }).getByText('Done')).toBeVisible();
  await expect(view.getByRole('table', { name: 'Device log' }).getByText(/job f4ke-1 done/)).toBeVisible();
});
