import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NEW_TAPE_LENGTH } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById } from '../media/catalogue.ts';
import { templateById, templateDesign } from '../templates/catalogue.ts';
import { harness, pause, renderApp } from '../testing/appHarness.tsx';

/* Templates on the Workbench: the badge and flyout, the Apply confirm, Fields with their Hints, Examples and prefills, and the reload dialog. */

type Screen = Awaited<ReturnType<typeof renderApp>>;

const SHIPPING = mediaById('paper-54x101');
const SPOOLS = templateById('paper-54x101-filament-spools')!;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(async () => {
  harness.reset();
  await page.viewport(1280, 800);
});

/** The element drawn on the canvas for the Field with this key. */
function field(screen: Screen, key: string): HTMLElement {
  const id = harness.settings.draft(SHIPPING).design.elements.find((element) => element.field?.key === key)?.id;
  const element = screen.container.querySelector<HTMLElement>(`.label [data-element="${id}"]`);
  if (element === null) {
    throw new Error(`no Field ${key} on the canvas`);
  }
  return element;
}

/** Selects the Field with this key by a mouse tap on its hit area. */
function select(key: string): void {
  const id = harness.settings.draft(SHIPPING).design.elements.find((element) => element.field?.key === key)?.id;
  const hit = document.querySelector<HTMLElement>(`[data-hit="${id}"]`);
  if (hit === null) {
    throw new Error(`no hit area for ${key}`);
  }
  const rect = hit.getBoundingClientRect();
  for (const type of ['pointerdown', 'pointerup']) {
    hit.dispatchEvent(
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

/** Opens the flyout of Shipping from its badge and picks the spool Template. */
async function pickSpools(screen: Screen): Promise<void> {
  await screen.getByRole('button', { name: 'Templates for Shipping' }).click();
  await screen.getByRole('menuitem', { name: /Filament spools \(2 per label\)/ }).click();
}

/** Opens on the untouched spool Template from the Draft, on Shipping. */
async function openOnSpools(languages?: string[]): Promise<Screen> {
  harness.saveDraft(templateDesign(SPOOLS, SHIPPING, NEW_TAPE_LENGTH), SHIPPING);
  const screen = await renderApp(languages === undefined ? {} : { languages });
  await expect.element(screen.getByRole('button', { name: /^(Shipping|Versand) · 54 × 101 mm$/ })).toHaveAttribute('aria-pressed', 'true');
  return screen;
}

describe('Template badge and flyout', () => {
  it('marks each paper Media with its number of Templates, and tape with none', async () => {
    const screen = await renderApp();

    await expect.element(screen.getByRole('button', { name: 'Templates for Shipping' })).toHaveTextContent('3 templates ›');
    await expect.element(screen.getByRole('button', { name: 'Templates for Address' })).toHaveTextContent('3 templates ›');
    await expect.element(screen.getByRole('button', { name: 'Templates for Lever arch' })).toHaveTextContent('2 templates ›');
    await expect.element(screen.getByRole('button', { name: 'Templates for Appointment card' })).toHaveTextContent('2 templates ›');
    await expect.element(screen.getByRole('button', { name: /Templates for .*tape/ })).not.toBeInTheDocument();
  });

  it('opens after hovering over a paper Media, listing Text first with its Fields', async () => {
    const screen = await renderApp();

    await userEvent.hover(screen.getByRole('button', { name: 'Shipping · 54 × 101 mm' }));
    await pause(400);

    const flyout = screen.getByRole('menu', { name: 'Templates for Shipping' });
    await expect.element(flyout).toBeVisible();
    const items = flyout.getByRole('menuitem').elements();
    expect(items.map((item) => item.querySelector('.template-name')?.textContent)).toEqual(['Text', 'Filament spools (2 per label)', 'Shipping label']);
    expect(items[1]?.textContent).toContain('Material');
  });

  it('switches Media and applies the picked Template without asking when nothing was filled in', async () => {
    const screen = await renderApp();

    await pickSpools(screen);

    await expect.element(screen.getByRole('menu')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Shipping · 54 × 101 mm' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByText('Nothing to print: fill in the label or add something')).toBeVisible();
    expect(harness.settings.draft(SHIPPING).design.elements).toHaveLength(SPOOLS.fields.length);
  });

  it('marks the Template in use', async () => {
    const screen = await openOnSpools();

    await screen.getByRole('button', { name: 'Templates for Shipping' }).click();

    await expect.element(screen.getByRole('menu', { name: 'Templates for Shipping' })).toBeVisible();
    const marked = [...document.querySelectorAll('.template-in-use')].map((mark) => mark.closest('[role="menuitem"]')?.getAttribute('aria-label'));
    expect(marked).toEqual(['Filament spools (2 per label)']);
  });
});

describe('Apply confirm', () => {
  it('asks before replacing a label with content on another Media, and Undo brings it back', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Keller');

    await pickSpools(screen);

    const dialog = screen.getByRole('alertdialog', { name: 'Apply “Filament spools (2 per label)”?' });
    await expect.element(dialog.getByText('This switches to Shipping · 54 × 101 mm and replaces everything on the label. You can undo it.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect.element(screen.getByRole('button', { name: 'Shipping · 54 × 101 mm' })).toHaveAttribute('aria-pressed', 'true');

    await screen.getByRole('button', { name: 'Undo' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Keller');
    await expect.element(screen.getByRole('button', { name: 'Shipping · 54 × 101 mm' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the label on Cancel', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Keller');
    await pickSpools(screen);

    await screen.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Keller');
  });
});

describe('Fields', () => {
  it('draws an empty Text Field’s Example inside it and its Hint on its edge, neither printed', async () => {
    const screen = await openOnSpools();

    // Material is the edited Text at first; Colour is drawn as a shape.
    const colour = field(screen, 'left-colour');
    expect(colour.querySelector('.field-example')?.textContent).toBe('Red');
    expect(colour.querySelector('.field-hint')?.textContent).toBe('Colour');
  });

  it('shows the hint chip, with the Example while empty and without once filled', async () => {
    const screen = await openOnSpools();
    select('left-colour');

    await expect.element(screen.getByRole('toolbar').getByText('Colour · e.g. Red')).toBeVisible();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Blue');

    await expect.element(screen.getByRole('toolbar').getByText('Colour', { exact: true })).toBeVisible();
    expect(field(screen, 'left-colour').querySelector('.field-hint')).toBeNull();
  });

  it('offers the Example as the edited Text’s placeholder', async () => {
    const screen = await openOnSpools();
    select('left-colour');

    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveAttribute('placeholder', 'Red');
  });

  it('goes on to the next Field with Enter in a single-line Field', async () => {
    const screen = await openOnSpools();
    select('left-material');
    await screen.getByRole('textbox', { name: 'Label text' }).fill('PLA');

    await userEvent.keyboard('{Enter}');

    await expect.element(screen.getByRole('toolbar').getByText('Colour · e.g. Red')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveFocus();
  });

  it('draws the untouched captions in the UI language, each beside its value', async () => {
    const screen = await openOnSpools(['de-DE']);

    expect(field(screen, 'left-nozzle-caption').textContent).toContain('Düse:');
  });

  it('names an empty Image slot by its Hint', async () => {
    const screen = await openOnSpools();

    expect(field(screen, 'left-logo').textContent).toBe('Brand logo · Click or drop a picture');
  });

  it('offers a QR Field’s Example as its Data placeholder', async () => {
    const screen = await openOnSpools();
    select('left-link');

    await expect.element(screen.getByRole('textbox', { name: 'Data' })).toHaveAttribute('placeholder', 'https://example.com');
  });
});

describe('Reload dialog', () => {
  it('asks whether to continue a Draft made for another Media, without Cancel', async () => {
    // The fake has printed nothing, so Last printed Media is the first entry, 6 mm tape.
    const seeded = templateDesign(SPOOLS, SHIPPING, NEW_TAPE_LENGTH);
    const elements = seeded.elements.map((element) => (element.field?.key === 'left-material' ? { ...element, text: 'PLA' } : element));
    harness.settings.saveDraft({ ...seeded, elements } as typeof seeded, SHIPPING);
    const screen = await renderApp();

    const dialog = screen.getByRole('alertdialog', { name: 'Continue your last label?' });
    await expect
      .element(dialog.getByText('It was made for Shipping · 54 × 101 mm. Switch to Shipping · 54 × 101 mm, or start a new label on 6 mm tape.'))
      .toBeVisible();
    await expect.element(dialog.getByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

    await dialog.getByRole('button', { name: 'Start new' }).click();
    await expect.element(screen.getByRole('button', { name: '6 mm tape' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Phone layout', () => {
  it('offers no Templates', async () => {
    await page.viewport(390, 844);
    const screen = await renderApp();

    await screen.getByRole('button', { name: 'Media: 6 mm tape' }).click();

    await expect.element(screen.getByRole('button', { name: 'Shipping · 54 × 101 mm' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: /^Templates for/ })).not.toBeInTheDocument();
  });
});
