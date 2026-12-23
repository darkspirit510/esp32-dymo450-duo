import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import { NEW_TAPE_LENGTH } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { harness, renderApp } from '../testing/appHarness.tsx';

/* The QR code on the Workbench: Add QR on paper only, the inline Data field, the QR settings pop-over. */

const ADDRESS = mediaById('paper-28x89');

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

function qr(id: string, box: BarcodeElement['box'], data: string): BarcodeElement {
  return { id, kind: 'barcode', box, locked: false, symbology: 'qr', data, options: { errorCorrection: 'M' } };
}

async function openWith(...elements: BarcodeElement[]) {
  harness.settings.saveDraft({ elements, tapeLength: NEW_TAPE_LENGTH }, ADDRESS);
  const screen = await renderApp();
  await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
  return screen;
}

function savedQr(): BarcodeElement | undefined {
  return harness.settings.draft(ADDRESS).design.elements.find((element): element is BarcodeElement => element.kind === 'barcode');
}

describe('Add QR', () => {
  it('is disabled on tape, saying why', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: '12 mm tape' }).click();

    const add = screen.getByRole('button', { name: 'Add a QR code' });
    await expect.element(add).toBeDisabled();
    await expect.element(add).toHaveAttribute('title', 'QR codes are for paper labels only');
  });

  it('adds an empty QR code on paper, drawn as a dashed placeholder, with the Data field ready', async () => {
    const screen = await openWith();

    await screen.getByRole('button', { name: 'Add a QR code' }).click();

    expect(document.querySelector('.qr-placeholder')).not.toBeNull();
    const data = screen.getByRole('textbox', { name: 'Data' });
    await expect.element(data).toHaveAttribute('placeholder', 'Link or text');
    await expect.element(screen.getByText('Nothing to print: fill in the label or add something')).toBeVisible();
  });
});

describe('QR code controls', () => {
  it('takes data from the Data field, draws the code and reads out its dots per module', async () => {
    const screen = await openWith(qr('q', { x: 34.5, y: 4, w: 20, h: 20 }, ''));
    await userEvent.click(document.querySelector<HTMLElement>('[data-hit="q"]')!);

    await userEvent.fill(screen.getByRole('textbox', { name: 'Data' }), 'https://example.com');

    expect(savedQr()?.data).toBe('https://example.com');
    expect(document.querySelector('.qr-placeholder')).toBeNull();
    await expect.element(screen.getByRole('img', { name: 'QR code' })).toBeVisible();
    await expect.element(screen.getByText('7 dots per module')).toBeVisible();
    await expect.element(screen.getByText('1 label will be printed.')).toBeVisible();
  });

  it('puts the caret in the Data field on a click on the selected QR code', async () => {
    const screen = await openWith(qr('q', { x: 34.5, y: 4, w: 20, h: 20 }, 'https://example.com'));
    const hit = document.querySelector<HTMLElement>('[data-hit="q"]')!;
    await userEvent.click(hit);

    await userEvent.click(hit);

    await expect.element(screen.getByRole('textbox', { name: 'Data' })).toHaveFocus();
  });

  it('shows the error correction, version, modules and dots per module in the QR settings pop-over', async () => {
    const screen = await openWith(qr('q', { x: 34.5, y: 4, w: 20, h: 20 }, 'https://example.com'));
    await userEvent.click(document.querySelector<HTMLElement>('[data-hit="q"]')!);

    await screen.getByRole('button', { name: 'QR settings' }).click();

    const settings = screen.getByRole('dialog', { name: 'QR settings' });
    await expect.element(settings.getByRole('radio', { name: 'M (15 %)' })).toBeChecked();
    await expect.element(settings.getByText('Version 2')).toBeVisible();
    await expect.element(settings.getByText('25 × 25 modules')).toBeVisible();
    await expect.element(settings.getByText('7 dots per module')).toBeVisible();

    await settings.getByRole('radio', { name: 'H (30 %)' }).click();

    expect(savedQr()?.options.errorCorrection).toBe('H');
    await expect.element(settings.getByText('Version 3')).toBeVisible();
  });

  it('blocks Print for a QR code too small for its data, with a chip that it may not scan', async () => {
    const screen = await openWith(qr('q', { x: 34.5, y: 4, w: 8, h: 8 }, 'https://example.com'));

    await expect.element(screen.getByText(/^QR code too small for its data/)).toBeVisible();
    await expect.element(screen.getByText('Make the box larger or shorten the data.', { exact: true })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'QR code may not scan' })).toBeVisible();
  });
});
