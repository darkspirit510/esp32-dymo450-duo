import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { Box } from '../design/Box.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import type { LineElement } from '../design/LineElement.ts';
import { NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, textTemplateText } from '../design/newDesign.ts';
import type { TextElement } from '../design/TextElement.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { harness, renderApp } from '../testing/appHarness.tsx';

/*
 * Placing Elements with a mouse on the Workbench. Pointer events are dispatched at screen positions worked out
 * from the drawn boxes, so a drag of n mm moves the pointer by n × the canvas zoom.
 */

const ADDRESS = mediaById('paper-28x89');

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

function boxedText(id: string, text: string, box: Box, changes: Partial<TextElement> = {}): TextElement {
  return { ...textTemplateText(id, { ...NEW_TEXT_FORMAT, text, fit: 'none' }, ADDRESS), box, locked: false, ...changes };
}

function line(id: string, box: Box, changes: Partial<LineElement> = {}): LineElement {
  return { id, kind: 'line', box, locked: false, orientation: 'horizontal', style: 'solid', ...changes };
}

// Address: printable 5.842–87.376 mm along, 1.524–26.839 mm across; nothing to snap to near x = 15.
const fits = boxedText('fits', 'Ok', { x: 10, y: 3, w: 30, h: 8 }, { fit: 'fit' });
const cut = line('cut', { x: 10, y: 20, w: 40, h: 0.5 });

async function openWith(...elements: DesignElement[]) {
  harness.settings.saveDraft({ elements, tapeLength: NEW_TAPE_LENGTH }, ADDRESS);
  const screen = await renderApp();
  await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
  return screen;
}

function saved(id: string): DesignElement | undefined {
  return harness.settings.draft(ADDRESS).design.elements.find((element) => element.id === id);
}

function hit(id: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-hit="${id}"]`);
  if (element === null) {
    throw new Error(`no hit area for ${id}`);
  }
  return element;
}

/** CSS px per mm on the canvas, from the drawn label (3.5 in = 88.9 mm long). */
function zoom(): number {
  return document.querySelector<HTMLElement>('.label')!.getBoundingClientRect().width / 88.9;
}

/** A mouse gesture on `target`: pressed at its centre, then moved by mm, then released. */
class Gesture {
  private readonly x: number;
  private readonly y: number;

  constructor(
    private readonly target: HTMLElement,
    private readonly options: { altKey?: boolean; pointerType?: string } = {},
  ) {
    const rect = target.getBoundingClientRect();
    this.x = rect.left + rect.width / 2;
    this.y = rect.top + rect.height / 2;
    this.send('pointerdown', 0, 0);
  }

  moveBy(dxMm: number, dyMm: number): this {
    const s = zoom();
    for (const part of [0.25, 0.5, 0.75, 1]) {
      this.send('pointermove', dxMm * s * part, dyMm * s * part);
    }
    return this;
  }

  release(dxMm = 0, dyMm = 0): void {
    const s = zoom();
    this.send('pointerup', dxMm * s, dyMm * s);
  }

  private send(type: string, dx: number, dy: number): void {
    this.target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: this.x + dx,
        clientY: this.y + dy,
        pointerId: 1,
        pointerType: this.options.pointerType ?? 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        altKey: this.options.altKey ?? false,
      }),
    );
  }
}

/** A press below the drag threshold: a tap. */
function tap(target: HTMLElement): void {
  new Gesture(target).release();
}

describe('Selecting and moving', () => {
  it('says what to do with nothing selected, disables the arrange group and reads out the label size', async () => {
    const screen = await openWith(fits, cut);

    await expect.element(screen.getByText('Select something on the label to change it.')).toBeVisible();
    for (const name of ['To front', 'To back', 'Duplicate', 'Lock position and size', 'Delete']) {
      await expect.element(screen.getByRole('button', { name })).toBeDisabled();
    }
    expect(document.querySelector('.status-bar .box-readout')?.textContent).toBe('28 × 89 mm');
    expect(document.querySelector('.work .readout')).toBeNull();
  });

  it('selects on press and reads out its position and size at the left of the status bar', async () => {
    const screen = await openWith(fits, cut);

    tap(hit('cut'));

    await expect.element(screen.getByText(/^x 10\.0\s+y 20\.0 · 40\.0 × 0\.5 mm$/)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Dashed' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'To front' })).toBeEnabled();
    expect(document.querySelectorAll('.selection .handle')).toHaveLength(2);
  });

  it('moves with a drag', async () => {
    await openWith(fits, cut);

    new Gesture(hit('cut')).moveBy(5, 2).release(5, 2);

    await expect.poll(() => saved('cut')?.box?.x).toBeCloseTo(15, 1);
    expect(saved('cut')?.box?.y).toBeCloseTo(22, 1);
  });

  it('does not move below the drag threshold', async () => {
    await openWith(fits, cut);
    const nudge = 2 / zoom();

    new Gesture(hit('cut')).moveBy(nudge, 0).release(nudge, 0);

    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();
    expect(saved('cut')?.box).toEqual(cut.box);
  });

  it('snaps to the centre line of the label with a pink guide, unless Alt is held', async () => {
    await openWith(fits, cut);

    // Its centre lands at 44.3 mm, near the label's centre line at 44.45 mm: with Alt it stays there.
    new Gesture(hit('cut'), { altKey: true }).moveBy(14.3, 0).release(14.3, 0);
    await expect.poll(() => saved('cut')?.box?.x).toBeCloseTo(24.3, 1);
    expect(document.querySelectorAll('.snap-guide')).toHaveLength(0);

    // Away past the drag threshold and back to 0.1 mm right of there: it snaps, with the guide while dragging.
    const gesture = new Gesture(hit('cut')).moveBy(5, 0).moveBy(0.1, 0);
    await expect.poll(() => document.querySelectorAll('.snap-guide').length).toBeGreaterThan(0);
    gesture.release(0.1, 0);
    await expect.poll(() => saved('cut')?.box?.x).toBeCloseTo(24.45, 2);
    await expect.poll(() => document.querySelectorAll('.snap-guide').length).toBe(0);
  });

  it('resizes a Line by its end', async () => {
    await openWith(fits, cut);
    tap(hit('cut'));
    await expect.poll(() => document.querySelector('.handle-e')).not.toBeNull();

    new Gesture(document.querySelector<HTMLElement>('.handle-e')!).moveBy(5, 3).release(5, 3);

    await expect.poll(() => saved('cut')?.box?.w).toBeCloseTo(45, 1);
    expect(saved('cut')?.box?.h).toBe(0.5);
  });

  it('gives a Text 8 handles', async () => {
    await openWith(fits, cut);

    tap(hit('fits'));

    await expect.poll(() => document.querySelectorAll('.selection .handle').length).toBe(8);
  });
});

describe('Locked', () => {
  it('shows a dashed frame with a padlock badge and no handles, and a drag moves nothing but shows the toast', async () => {
    const screen = await openWith(fits, { ...cut, locked: true });
    tap(hit('cut'));

    await expect.element(screen.getByText('Locked', { exact: true })).toBeVisible();
    expect(document.querySelector('.selection.locked')).not.toBeNull();
    expect(document.querySelectorAll('.selection .handle')).toHaveLength(0);

    new Gesture(hit('cut')).moveBy(5, 0).release(5, 0);

    await expect.element(screen.getByText('Locked. Unlock it with the padlock to move or resize it.')).toBeVisible();
    expect(saved('cut')?.box).toEqual(cut.box);
  });

  it('flips with the padlock, which stays enabled while the rest of the arrange group is not', async () => {
    const screen = await openWith(fits, cut);
    tap(hit('cut'));

    await screen.getByRole('button', { name: 'Lock position and size' }).click();

    await expect.element(screen.getByRole('button', { name: 'Unlock to move or resize' })).toBeEnabled();
    await expect.element(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    await expect.poll(() => saved('cut')?.locked).toBe(true);
  });

  it('can still be typed into', async () => {
    const screen = await openWith({ ...fits, locked: true }, cut);
    tap(hit('fits'));
    await expect.poll(() => document.querySelector('.selection.locked')).not.toBeNull();

    tap(hit('fits'));

    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveFocus();
  });
});

describe('Toolbar row', () => {
  it('adds a Text centred on the label, selected, with the Text controls', async () => {
    const screen = await openWith(fits, cut);

    await screen.getByRole('button', { name: 'Add text' }).click();

    await expect.element(screen.getByText(/^x 26\.6\s+y 9\.2 · 40\.0 × 10\.0 mm/)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Bold' })).toBeVisible();
    expect(harness.settings.draft(ADDRESS).design.elements).toHaveLength(3);
  });

  it('adds a Line, selected, with the Line controls', async () => {
    const screen = await openWith(fits, cut);

    await screen.getByRole('button', { name: 'Add a line' }).click();
    await screen.getByRole('button', { name: 'Dotted' }).click();
    await screen.getByRole('button', { name: 'Thicker' }).click();

    await expect.element(screen.getByRole('toolbar').getByText('0.6 mm', { exact: true })).toBeVisible();
    await expect.poll(() => saved('e1')).toMatchObject({ kind: 'line', style: 'dotted' });
  });

  it('restacks, duplicates and deletes the selected Element', async () => {
    const screen = await openWith(cut, fits);
    const order = () => [...document.querySelectorAll<HTMLElement>('.label .element')].map((element) => element.dataset['element']);
    tap(hit('cut'));

    await screen.getByRole('button', { name: 'To front' }).click();
    await expect.poll(order).toEqual(['fits', 'cut']);
    await screen.getByRole('button', { name: 'To back' }).click();
    await expect.poll(order).toEqual(['cut', 'fits']);
    await screen.getByRole('button', { name: 'Duplicate' }).click();
    await expect.poll(order).toEqual(['cut', 'fits', 'e1']);
    await screen.getByRole('button', { name: 'Delete' }).click();
    await expect.poll(order).toEqual(['cut', 'fits']);
  });
});

describe('Keys', () => {
  it('nudges by 0.5 mm, or 5 mm with Shift, and Undo takes the run back in one step', async () => {
    const screen = await openWith(fits, cut);
    tap(hit('cut'));
    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();

    await userEvent.keyboard('{ArrowRight}{ArrowRight}{Shift>}{ArrowDown}{/Shift}');

    await expect.element(screen.getByText(/^x 11\.0\s+y 25\.0 ·/)).toBeVisible();
    await screen.getByRole('button', { name: 'Undo' }).click();
    await expect.element(screen.getByText(/^x 10\.0\s+y 20\.0 ·/)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await screen.getByRole('button', { name: 'Redo' }).click();
    await expect.element(screen.getByText(/^x 11\.0\s+y 25\.0 ·/)).toBeVisible();
  });

  it('undoes with ⌘Z and redoes with ⇧⌘Z', async () => {
    await openWith(fits, cut);
    tap(hit('cut'));
    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(() => saved('cut')?.box?.x).toBe(9.5);

    await userEvent.keyboard('{Meta>}z{/Meta}');
    await expect.poll(() => saved('cut')?.box?.x).toBe(10);
    await userEvent.keyboard('{Shift>}{Meta>}z{/Meta}{/Shift}');
    await expect.poll(() => saved('cut')?.box?.x).toBe(9.5);
  });

  it('duplicates with ⌘D and deletes with Delete or Backspace', async () => {
    await openWith(fits, cut);
    tap(hit('cut'));
    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();

    await userEvent.keyboard('{Meta>}d{/Meta}');
    await expect.poll(() => saved('e1')?.box).toEqual({ x: 12, y: 22, w: 40, h: 0.5 });
    await userEvent.keyboard('{Delete}');
    await expect.poll(() => saved('e1')).toBeUndefined();
    tap(hit('cut'));
    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();
    await userEvent.keyboard('{Backspace}');
    await expect.poll(() => saved('cut')).toBeUndefined();
  });
});

describe('Typing in the box', () => {
  it('starts with a tap on the selected Text or Enter, and Escape ends it', async () => {
    const screen = await openWith(fits, cut);
    const textbox = screen.getByRole('textbox', { name: 'Label text' });
    tap(hit('fits'));
    await expect.poll(() => document.querySelector('.selection')).not.toBeNull();
    await expect.element(textbox).not.toHaveFocus();

    tap(hit('fits'));
    await expect.element(textbox).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(textbox).not.toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await expect.element(textbox).toHaveFocus();
  });

  it('keeps Delete and the arrows for the text while typing', async () => {
    const screen = await openWith(fits, cut);
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Okay');

    await userEvent.keyboard('{Backspace}{ArrowLeft}');

    await expect.poll(() => saved('fits')).toMatchObject({ text: 'Oka', box: fits.box });
  });

  it('takes a run of typing back in one Undo step', async () => {
    const screen = await openWith(fits, cut);
    const textbox = screen.getByRole('textbox', { name: 'Label text' });
    await textbox.fill('Ok');
    await userEvent.keyboard(' then');
    await expect.element(textbox).toHaveValue('Ok then');
    await userEvent.keyboard('{Escape}');

    await screen.getByRole('button', { name: 'Undo' }).click();

    await expect.element(textbox).toHaveValue('Ok');
  });
});

describe('Tape', () => {
  const TAPE = mediaById('tape-12');

  it('offers the Auto width toggle for a tape Text, and turning it off keeps the width', async () => {
    harness.settings.saveDraft({ elements: [textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE), cut], tapeLength: NEW_TAPE_LENGTH }, TAPE);
    const screen = await renderApp();
    await screen.getByRole('button', { name: /^12 mm tape/ }).click();
    tap(hit('t'));
    const toggle = screen.getByRole('button', { name: 'Auto width' });
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'true');

    await toggle.click();

    await expect.element(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(harness.settings.draft(TAPE).design.elements[0]).toMatchObject({ autoWidth: false, box: { x: 10.5 } });
  });

  it('has no Auto width toggle on paper', async () => {
    const screen = await openWith(fits, cut);
    tap(hit('fits'));

    await expect.element(screen.getByRole('button', { name: 'Bold' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Auto width' }).query()).toBeNull();
  });
});

describe('Switch-Media confirm', () => {
  it('asks before clearing a label that only fits its Media, and Cancel keeps it', async () => {
    const screen = await openWith(fits, cut);

    await screen.getByRole('button', { name: /^12 mm tape/ }).click();

    const confirm = screen.getByRole('alertdialog', { name: 'Switch to 12 mm tape?' });
    await expect.element(confirm.getByText('The label will be cleared, because its layout only fits Address · 28 × 89 mm.')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: /Address · 28 × 89 mm/ })).toHaveAttribute('aria-pressed', 'true');
    expect(harness.settings.draft(ADDRESS).design.elements).toHaveLength(2);
  });

  it('switches and clears the label once confirmed', async () => {
    const screen = await openWith(fits, cut);
    await screen.getByRole('button', { name: /^12 mm tape/ }).click();

    await screen.getByRole('button', { name: 'Switch and clear' }).click();

    await expect.element(screen.getByRole('button', { name: /^12 mm tape/ })).toHaveAttribute('aria-pressed', 'true');
    const tape = harness.settings.draft(mediaById('tape-12'));
    expect(tape.mediaId).toBe('tape-12');
    expect(tape.design.elements).toHaveLength(1);
  });
});
