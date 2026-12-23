import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DesignElement } from '../design/DesignElement.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import { page } from 'vitest/browser';
import { NEW_TAPE_LENGTH } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { harness, receivedJobs, renderApp } from '../testing/appHarness.tsx';
import { pictureFile } from '../testing/pictureFile.ts';

/* Images on the Workbench: adding, filling, emptying and formatting them, by toolbar, click and drop. */

const ADDRESS = mediaById('paper-28x89');

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** An Image from the Draft: an empty slot, since the Draft never holds a picture. */
const slot: ImageElement = { id: 'logo', kind: 'image', box: { x: 10, y: 3, w: 20, h: 10 }, locked: false, photo: false };

async function openWith(...elements: DesignElement[]) {
  harness.settings.saveDraft({ elements, tapeLength: NEW_TAPE_LENGTH }, ADDRESS);
  const screen = await renderApp();
  await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
  return screen;
}

function hit(id: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-hit="${id}"]`);
  if (element === null) {
    throw new Error(`no hit area for ${id}`);
  }
  return element;
}

/** A mouse press and release at the centre of `target`, below the drag threshold: a tap. */
function tap(target: HTMLElement): void {
  const rect = target.getBoundingClientRect();
  for (const type of ['pointerdown', 'pointerup']) {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
      }),
    );
  }
}

/** Drops `file` on `target`, as dragging it from the desktop would. */
function drop(target: HTMLElement, file: File): boolean {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  return target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
}

describe('Adding an Image', () => {
  it('adds one from the toolbar, selected and on top, shows it as the dots it prints and prints it without text', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: /^12 mm tape/ }).click();

    await screen.getByLabelText('Add an image').upload(await pictureFile());

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
    await expect.element(screen.getByLabelText('Replace picture…')).toBeInTheDocument();
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    // Two pixels across the 9.031 mm band: 18.062 mm wide, appended at 31.5 mm after the empty Text's frame, so
    // Auto length is 49.562 + 10.5 = 60.062 mm, 426 rows of 8 bytes.
    await expect.poll(receivedJobs).toEqual([
      expect.objectContaining({ query: expect.objectContaining({ media: 'tape-12', rows: '426' }), bytes: 8 * 426 }),
    ]);
  });

  it('offers no docked Image controls: no end, no height', async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Add an image').upload(await pictureFile());

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
    expect(screen.container.querySelector('input[type="range"]')).toBeNull();
    expect(screen.container.textContent).not.toContain('Image at the');
  });

  it('adds several Images, and a duplicate shares the picture', async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Add an image').upload(await pictureFile());
    await screen.getByLabelText('Add an image').upload(await pictureFile(4, 4));

    await screen.getByRole('button', { name: 'Duplicate' }).click();

    await expect.poll(() => screen.getByRole('img', { name: 'Image' }).elements().length).toBe(3);
  });

  it("says when it can't read a file, adding nothing", async () => {
    const screen = await renderApp();

    await screen.getByLabelText('Add an image').upload(new File(['no picture'], 'broken.png', { type: 'image/png' }));

    await expect.element(screen.getByText("Can't read this image")).toBeVisible();
    expect(harness.settings.draft(ADDRESS).design.elements.some((element) => element.kind === 'image')).toBe(false);
  });
});

describe('An empty slot', () => {
  it('comes back from the Draft as a dashed box with a picture icon that prints nothing', async () => {
    const screen = await openWith(slot);

    await expect.element(screen.getByText('Click or drop a picture')).toBeVisible();
    expect(document.querySelector('.image-slot svg')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'Image' }).elements()).toHaveLength(0);
    await expect.element(screen.getByText(/^Nothing to print/)).toBeVisible();
  });

  it('is filled by Choose picture…, keeping its box', async () => {
    const screen = await openWith(slot);
    tap(hit('logo'));

    await screen.getByLabelText('Choose picture…').upload(await pictureFile());

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
    await expect.element(screen.getByText('x 10.0  y 3.0 · 20.0 × 10.0 mm')).toBeVisible();
  });

  it('is filled by dropping a picture on it', async () => {
    const screen = await openWith(slot);

    expect(drop(hit('logo'), await pictureFile())).toBe(false);

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
  });

  it('opens the file picker on a click on the selected slot', async () => {
    await openWith(slot);
    const opened = vi.spyOn(HTMLInputElement.prototype, 'click');
    tap(hit('logo'));

    expect(opened).not.toHaveBeenCalled();

    tap(hit('logo'));

    await expect.poll(() => opened.mock.contexts.filter((input) => input instanceof HTMLInputElement && input.type === 'file').length).toBe(1);
  });

  it('opens the file picker only once per click, not again when the canvas is drawn anew', async () => {
    await openWith(slot);
    const opened = vi.spyOn(HTMLInputElement.prototype, 'click');
    tap(hit('logo'));
    tap(hit('logo'));
    expect(opened).toHaveBeenCalledTimes(1);

    // The phone layout and back draw a new canvas.
    await page.viewport(390, 844);
    await expect.poll(() => document.querySelector('.phone')).not.toBeNull();
    await page.viewport(1280, 800);
    await expect.poll(() => document.querySelector('.workbench')).not.toBeNull();

    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('leaves a text dropped on the label text to the browser', async () => {
    const screen = await renderApp();
    const textarea = screen.getByRole('textbox', { name: 'Label text' }).element();
    const transfer = new DataTransfer();
    transfer.setData('text/plain', 'Box 3');

    expect(textarea.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))).toBe(true);
  });

  it('is what Remove picture leaves of an Image', async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Add an image').upload(await pictureFile());

    await screen.getByRole('button', { name: 'Remove picture' }).click();

    await expect.element(screen.getByText('Click or drop a picture')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Image' }).elements()).toHaveLength(0);
    await expect.element(screen.getByLabelText('Choose picture…')).toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Remove picture' })).toBeDisabled();
  });
});

describe('Image controls', () => {
  it('turns Sharp into Photo and back', async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Add an image').upload(await pictureFile());
    await expect.element(screen.getByRole('button', { name: 'Sharp' })).toHaveAttribute('aria-pressed', 'true');

    await screen.getByRole('button', { name: 'Photo' }).click();

    await expect.element(screen.getByRole('button', { name: 'Photo' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('button', { name: 'Sharp' })).toHaveAttribute('aria-pressed', 'false');
  });

  it("says when it can't read a replacement, keeping the picture it has", async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Add an image').upload(await pictureFile());

    await screen.getByLabelText('Replace picture…').upload(new File(['no picture'], 'broken.png', { type: 'image/png' }));

    await expect.element(screen.getByText("Can't read this image")).toBeVisible();
    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
  });

  it('brings Images back as empty slots after a reload, keeping the text', async () => {
    const first = await renderApp();
    await first.getByRole('textbox', { name: 'Label text' }).fill('Box 3');
    await first.getByLabelText('Add an image').upload(await pictureFile());
    await expect.element(first.getByRole('img', { name: 'Image' })).toBeVisible();
    expect(harness.settings.draft(ADDRESS).design.elements.map((element) => element.kind)).toEqual(['text', 'image']);
    first.unmount();

    const again = await renderApp();

    await expect.element(again.getByRole('textbox', { name: 'Label text' })).toHaveValue('Box 3');
    await expect.element(again.getByText('Click or drop a picture')).toBeVisible();
    expect(again.getByRole('img', { name: 'Image' }).elements()).toHaveLength(0);
  });
});
