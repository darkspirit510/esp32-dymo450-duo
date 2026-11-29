import type { Page, TestInfo } from '@playwright/test';

/*
 * The steps that differ between the Workbench and the phone layout, so one flow runs on every viewport.
 */

/** The phone projects get the phone layout (shorter side below 600 px). */
export function onPhone(testInfo: TestInfo): boolean {
  return testInfo.project.name.startsWith('phone-');
}

/** Picks a Media: from the sidebar or strip, or on the phone from the Media sheet behind the top-bar button. */
export async function pickMedia(page: Page, testInfo: TestInfo, name: RegExp): Promise<void> {
  if (onPhone(testInfo)) {
    await page.getByRole('button', { name: /^Media:/ }).click();
    await page.getByRole('region', { name: 'Media' }).getByRole('button', { name }).click();
  } else {
    await page.getByRole('button', { name }).click();
  }
}

/** Types on the label; on the phone, Done then ends typing so the status line and Print are back. */
export async function typeLabel(page: Page, testInfo: TestInfo, text: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Label text' }).fill(text);
  if (onPhone(testInfo)) {
    await page.getByRole('button', { name: 'Done' }).click();
  }
}
