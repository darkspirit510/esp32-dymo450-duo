import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { harness, receivedJobs, renderApp } from '../testing/appHarness.tsx';
import { pictureFile } from '../testing/pictureFile.ts';

type Screen = Awaited<ReturnType<typeof renderApp>>;

const PORTRAIT = [390, 844] as const;
const LANDSCAPE = [844, 390] as const;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(async () => {
  harness.reset();
  await page.viewport(...PORTRAIT);
});

function rect(element: Element): DOMRect {
  return element.getBoundingClientRect();
}

function one(screen: Screen, selector: string): HTMLElement {
  const element = screen.container.querySelector<HTMLElement>(selector);
  if (element === null) {
    throw new Error(`no ${selector}`);
  }
  return element;
}

/** Types on the label, then ends typing with Done so the bottom bar is back. */
async function type(screen: Screen, text: string): Promise<void> {
  await screen.getByRole('textbox', { name: 'Label text' }).fill(text);
  await screen.getByRole('button', { name: 'Done' }).click();
  await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeVisible();
}

describe('Layout switch', () => {
  it('lays a phone out as Canvas + sheets, without the Workbench sidebar or toolbar', async () => {
    const screen = await renderApp();

    await expect.element(screen.getByRole('button', { name: 'Media: 6 mm tape' })).toBeVisible();
    await expect.element(screen.getByRole('complementary', { name: 'Media' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('toolbar')).not.toBeInTheDocument();
  });

  it('keeps the Workbench on iPad mini portrait', async () => {
    await page.viewport(744, 1133);
    const screen = await renderApp();

    await expect.element(screen.getByRole('complementary', { name: 'Media' })).toBeVisible();
    await expect.element(screen.getByRole('toolbar', { name: 'Format' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: /^Media:/ })).not.toBeInTheDocument();
  });

  it('follows the viewport as it turns and grows, keeping the Design', async () => {
    const screen = await renderApp();
    await type(screen, 'Kept');

    await page.viewport(...LANDSCAPE);
    await expect.element(screen.getByRole('region', { name: 'Format' })).toBeVisible();
    await page.viewport(1280, 800);
    await expect.element(screen.getByRole('complementary', { name: 'Media' })).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Kept');
  });
});

describe('Portrait', () => {
  it('has the media button and gear on top, the canvas, the status line and the bottom bar', async () => {
    const screen = await renderApp();

    await expect.element(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toBeVisible();
    await expect.element(screen.getByRole('status').getByText('Tape printer')).toBeVisible();
    await expect.element(screen.getByRole('status').getByText('Ready')).toBeVisible();
    await expect.element(screen.getByText('Nothing to print: fill in the label or add something')).toBeVisible();
    for (const name of ['Format', 'Tape', 'Fewer copies', 'More copies']) {
      await expect.element(screen.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeVisible();
    expect(screen.getByRole('region').elements()).toHaveLength(0);

    // Top to bottom: top bar, canvas, status line, bottom bar; the bottom bar ends at the screen's foot.
    const top = rect(one(screen, '.top-bar'));
    const work = rect(one(screen, '.work'));
    const status = rect(screen.getByRole('status').element());
    const print = rect(screen.getByRole('button', { name: 'Print', exact: true }).element());
    expect(top.top).toBe(0);
    expect(work.top).toBeGreaterThanOrEqual(top.bottom - 1);
    expect(work.width).toBeCloseTo(PORTRAIT[0], 0);
    expect(status.top).toBeGreaterThanOrEqual(work.bottom - 1);
    expect(print.top).toBeGreaterThanOrEqual(status.bottom - 1);
    expect(print.bottom).toBeLessThanOrEqual(PORTRAIT[1]);
  });

  it('puts the size readout and the fit chips in the canvas corner', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('This text is far too long for anything');
    await screen.getByRole('button', { name: 'Done' }).click();
    await screen.getByRole('button', { name: 'Format', exact: true }).click();
    await screen.getByRole('button', { name: 'None' }).click();
    await screen.getByRole('combobox', { name: 'Size' }).selectOptions('72');
    await screen.getByRole('button', { name: 'Close' }).click();

    const chip = screen.getByRole('button', { name: 'Text is clipped' });
    await expect.element(chip).toBeVisible();
    const readout = one(screen, '.readout');
    expect(readout.contains(chip.element())).toBe(true);
    expect(one(screen, '.work').contains(readout)).toBe(true);
    await expect.element(screen.getByText('72 pt', { exact: true })).toBeVisible();
  });
});

describe('Sheets', () => {
  it('opens Format above the bottom bar with a grab handle and close button, keeping the label visible', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Format', exact: true }).click();

    const sheet = screen.getByRole('region', { name: 'Format' });
    await expect.element(sheet).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Format', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(sheet.element().querySelector('.sheet-grab')).not.toBeNull();
    const label = rect(one(screen, '.label'));
    const sheetBox = rect(sheet.element());
    const print = rect(screen.getByRole('button', { name: 'Print', exact: true }).element());
    expect(label.bottom).toBeLessThanOrEqual(sheetBox.top);
    expect(label.top).toBeGreaterThanOrEqual(rect(one(screen, '.top-bar')).bottom);
    expect(sheetBox.bottom).toBeLessThanOrEqual(print.top);

    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect.element(screen.getByRole('region', { name: 'Format' })).not.toBeInTheDocument();
  });

  it('opens the Image sheet from the bottom bar: add, then Replace picture…, Remove picture and Sharp / Photo as labelled rows', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Image', exact: true }).click();
    const sheet = screen.getByRole('region', { name: 'Image' });
    await sheet.getByLabelText('Choose picture…').upload(await pictureFile());

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
    for (const name of ['Remove picture', 'Sharp', 'Photo']) {
      await expect.element(sheet.getByRole('button', { name })).toBeVisible();
    }
    await expect.element(sheet.getByLabelText('Replace picture…')).toBeInTheDocument();
    expect(sheet.element().textContent).not.toMatch(/Image position|Image height/);
    const targets = [...sheet.element().querySelectorAll('button, label.btn')].filter((element) => !element.matches('.sheet-close'));
    expect(targets.length).toBeGreaterThanOrEqual(4);
    for (const target of targets) {
      expect(rect(target).height).toBeGreaterThanOrEqual(44);
    }
    await sheet.getByRole('button', { name: 'Photo' }).click();
    await expect.element(sheet.getByRole('button', { name: 'Photo' })).toHaveAttribute('aria-pressed', 'true');

    await sheet.getByRole('button', { name: 'Remove picture' }).click();

    await expect.element(screen.getByRole('img', { name: 'Image' })).not.toBeInTheDocument();
    await expect.element(screen.getByText('Click or drop a picture')).toBeVisible();
    await expect.element(sheet.getByLabelText('Choose picture…')).toBeInTheDocument();
  });

  it('lays Format out as labelled rows with 44 px targets, formatting the whole block', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Format', exact: true }).click();
    const sheet = screen.getByRole('region', { name: 'Format' });

    for (const caption of ['Font', 'Size', 'Style', 'Horizontal alignment', 'Vertical alignment', 'Text fit']) {
      await expect.element(sheet.getByText(caption, { exact: true })).toBeVisible();
    }
    const targets = [...sheet.element().querySelectorAll('button, select')].filter((element) => !element.matches('.sheet-close'));
    expect(targets.length).toBeGreaterThan(10);
    for (const target of targets) {
      expect(rect(target).height).toBeGreaterThanOrEqual(44);
      expect(rect(target).width).toBeGreaterThanOrEqual(44);
    }

    await sheet.getByRole('button', { name: 'Bold' }).click();
    await sheet.getByRole('button', { name: 'Right' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ fontWeight: '700', textAlign: 'right' });
  });

  it('opens only one sheet at a time', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Format', exact: true }).click();
    await screen.getByRole('button', { name: 'Tape', exact: true }).click();

    await expect.element(screen.getByRole('region', { name: 'Tape' })).toBeVisible();
    expect(screen.getByRole('region').elements()).toHaveLength(1);
    await screen.getByRole('button', { name: 'Media: 6 mm tape' }).click();
    await expect.element(screen.getByRole('region', { name: 'Media' })).toBeVisible();
    expect(screen.container.querySelectorAll('.sheet')).toHaveLength(1);
  });

  it('picks Media from a grid of thumbnails, and choosing one closes the sheet', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Media: 6 mm tape' }).click();
    const sheet = screen.getByRole('region', { name: 'Media' });
    expect(sheet.getByRole('button', { name: /mm/ }).elements()).toHaveLength(12);
    expect(sheet.element().querySelectorAll('.media-thumb')).toHaveLength(12);

    await sheet.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();

    await expect.element(screen.getByRole('region', { name: 'Media' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Media: Address · 28 × 89 mm' })).toBeVisible();
    await expect.element(screen.getByRole('status').getByText('Label printer')).toBeVisible();
    // Paper has no Tape sheet.
    await expect.element(screen.getByRole('button', { name: 'Tape', exact: true })).not.toBeInTheDocument();
  });

  it('sets the tape length and picks a Tape type from 13 swatches', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Media: 6 mm tape' }).click();
    await screen.getByRole('region', { name: 'Media' }).getByRole('button', { name: /^12 mm tape/ }).click();
    await type(screen, 'Test');
    await screen.getByRole('button', { name: 'Tape', exact: true }).click();
    const sheet = screen.getByRole('region', { name: 'Tape' });

    await expect.element(sheet.getByRole('textbox', { name: 'Length in cm' })).toHaveValue('4.00');
    await expect.element(sheet.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
    const swatches = sheet.getByRole('group', { name: 'Tape type' }).getByRole('button');
    expect(swatches.elements()).toHaveLength(13);
    await sheet.getByRole('button', { name: 'White on Black' }).click();
    await expect.element(sheet.getByRole('button', { name: 'White on Black' })).toHaveAttribute('aria-pressed', 'true');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.poll(receivedJobs).toEqual([
      { query: { printer: 'tape', bytesPerRow: '8', rows: '283', copies: '1', media: 'tape-12', tapeType: '10' }, bytes: 8 * 283 },
    ]);
  });
});

describe('Landscape', () => {
  beforeEach(async () => {
    await page.viewport(...LANDSCAPE);
  });

  it('shows a fixed side panel on the right, Format by default, with the status line, tabs, copies and a full-width Print at its foot', async () => {
    const screen = await renderApp();

    const sheet = screen.getByRole('region', { name: 'Format' });
    await expect.element(sheet).toBeVisible();
    await expect.element(sheet.getByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    const panel = rect(one(screen, '.side-panel'));
    const work = rect(one(screen, '.work'));
    const print = rect(screen.getByRole('button', { name: 'Print', exact: true }).element());
    const status = rect(screen.getByRole('status').element());
    expect(panel.right).toBeCloseTo(LANDSCAPE[0], 0);
    expect(panel.height).toBeCloseTo(LANDSCAPE[1], 0);
    expect(work.right).toBeLessThanOrEqual(panel.left + 1);
    for (const box of [print, status, rect(screen.getByRole('button', { name: 'More copies' }).element())]) {
      expect(box.left).toBeGreaterThanOrEqual(panel.left);
    }
    expect(print.width).toBeGreaterThan(panel.width - 40);
    expect(print.bottom).toBeLessThanOrEqual(LANDSCAPE[1]);
    expect(status.top).toBeGreaterThanOrEqual(rect(sheet.element()).bottom - 1);
    await expect.element(screen.getByRole('button', { name: 'Format', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches the panel with the Tape tab and the media button, and goes back to Format after a pick', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Tape', exact: true }).click();
    await expect.element(screen.getByRole('region', { name: 'Tape' })).toBeVisible();
    await screen.getByRole('button', { name: 'Media: 6 mm tape' }).click();
    await screen.getByRole('region', { name: 'Media' }).getByRole('button', { name: /^19 mm tape/ }).click();

    await expect.element(screen.getByRole('region', { name: 'Format' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Media: 19 mm tape' })).toBeVisible();
  });
});

describe('Typing', () => {
  it('leaves only the top bar, with Done in place of the gear, and the label', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Format', exact: true }).click();

    await screen.getByRole('textbox', { name: 'Label text' }).click();

    await expect.element(screen.getByRole('button', { name: 'Done' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: /^Media:/ })).toBeVisible();
    await expect.element(screen.getByRole('region')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Format', exact: true })).not.toBeInTheDocument();
  });

  it('ends with Done', async () => {
    const screen = await renderApp();
    const text = screen.getByRole('textbox', { name: 'Label text' });
    await text.fill('Box');

    await screen.getByRole('button', { name: 'Done' }).click();

    await expect.element(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
    await expect.element(text).not.toHaveFocus();
    await expect.element(text).toHaveValue('Box');
  });

  it('ends with a tap beside the label', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Box');

    await userEvent.click(page.elementLocator(one(screen, '.work')), { position: { x: 6, y: 6 } });

    await expect.element(screen.getByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeVisible();
  });

  it('hides the side panel in landscape, so the label gets the full width', async () => {
    await page.viewport(...LANDSCAPE);
    const screen = await renderApp();

    await screen.getByRole('textbox', { name: 'Label text' }).click();

    await expect.element(screen.getByRole('button', { name: 'Done' })).toBeVisible();
    await expect.element(screen.getByRole('region')).not.toBeInTheDocument();
    expect(rect(one(screen, '.work')).width).toBeCloseTo(LANDSCAPE[0], 0);
  });
});

describe('Print feedback on the phone', () => {
  it('turns Print into "Printing n of N" with Cancel, then shows the Cancelled banner', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await type(screen, 'Test');
    await screen.getByRole('button', { name: 'More copies' }).click();
    await screen.getByRole('button', { name: 'More copies' }).click();
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    const printing = screen.getByText('Printing 1 of 3');
    await expect.element(printing).toBeVisible();
    // The greyed-out copies step aside, so progress and Cancel fit beside the tabs, unclipped.
    await expect.element(screen.getByRole('button', { name: 'More copies' })).not.toBeInTheDocument();
    expect(printing.element().scrollWidth).toBeLessThanOrEqual(printing.element().clientWidth);
    const cancel = rect(screen.getByRole('button', { name: 'Cancel' }).element());
    expect(rect(printing.element()).right).toBeLessThanOrEqual(cancel.left);
    expect(cancel.right).toBeLessThanOrEqual(PORTRAIT[0]);
    await screen.getByRole('button', { name: 'Cancel' }).click();
    harness.advance(1500);

    const banner = screen.getByRole('alert');
    await expect.element(banner.getByText('Cancelled: 1 of 3 printed')).toBeVisible();
    await expect.element(banner).toBeInViewport();
    await banner.getByRole('button', { name: 'Dismiss' }).click();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('shows ✓ Printed in place of Print', async () => {
    const screen = await renderApp();
    await type(screen, 'Test');

    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.element(screen.getByRole('button', { name: '✓ Printed' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('asks for tape in the waiting dialog, and Cancel clears it', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await type(screen, 'Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    const dialog = screen.getByRole('dialog', { name: 'Insert tape' });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog).toBeInViewport();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('alert').getByText('Cancelled: 0 of 1 printed')).toBeVisible();
  });

  it('opens the settings from the gear', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Settings' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  });
});
