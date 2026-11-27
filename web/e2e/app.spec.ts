import { expect, test } from '@playwright/test';

test('the app loads and shows its Version', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('DYMO Label Designer');
  await expect(page.getByRole('heading', { name: 'DYMO Label Designer' })).toBeVisible();
  await expect(page.getByText(/^Version \S+$/)).toBeVisible();
});
