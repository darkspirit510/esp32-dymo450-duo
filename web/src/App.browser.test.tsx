import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FakeScenario } from '../fake-api/FakeScenario.ts';
import type { Box } from './design/Box.ts';
import type { DesignElement } from './design/DesignElement.ts';
import type { LineElement } from './design/LineElement.ts';
import { NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, textTemplateText } from './design/newDesign.ts';
import type { TextElement } from './design/TextElement.ts';
import { loadBundledFonts } from './fonts/loadBundledFonts.ts';
import { mediaById } from './media/catalogue.ts';
import { fakeFetch, harness, pause, receivedJobs, renderApp } from './testing/appHarness.tsx';
import { pictureFile } from './testing/pictureFile.ts';

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

function script(scenario: FakeScenario): void {
  harness.fake.setScenario(scenario);
}

describe('Workbench', () => {
  it('shows the app name, the gear and the media picker with every Media', async () => {
    const screen = await renderApp();

    await expect.element(screen.getByRole('heading', { name: 'DYMO Label Designer' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
    const picker = screen.getByRole('complementary', { name: 'Media' });
    expect(picker.getByRole('button').elements()).toHaveLength(12);
    await expect.element(picker.getByRole('button', { name: /^6 mm tape/ })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(picker.getByRole('button', { name: /Address · 28 × 89 mm/ })).toBeVisible();
  });

  it('picks Media, takes typed text, prints and sends the rendered raster', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Shelf 3');
    await screen.getByRole('button', { name: 'More copies' }).click();
    await expect.element(screen.getByText('2 labels will be printed.')).toBeVisible();
    await expect.element(screen.getByText('Label printer')).toBeVisible();
    await expect.element(screen.getByText('Ready')).toBeVisible();
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.poll(receivedJobs).toEqual([
      {
        // 28 × 89 mm at 300 dpi: a 299-dot band (38 bytes) over the 963-row imageable area.
        query: { printer: 'label', bytesPerRow: '38', rows: '963', copies: '2', media: 'paper-28x89', pageLength: '1050' },
        bytes: 38 * 963,
      },
    ]);
  });

  it('prints tape with its Tape type and length', async () => {
    const screen = await renderApp();

    await screen.getByRole('button', { name: /^12 mm tape/ }).click();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('combobox', { name: 'Tape type' }).selectOptions('White on Black');
    await expect.element(screen.getByRole('textbox', { name: 'Length in cm' })).toHaveValue('4.00');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.poll(receivedJobs).toEqual([
      { query: { printer: 'tape', bytesPerRow: '8', rows: '283', copies: '1', media: 'tape-12', tapeType: '10' }, bytes: 8 * 283 },
    ]);
  });

  it('formats the whole block from the toolbar', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Box');
    const bold = screen.getByRole('button', { name: 'Bold' });

    await bold.click();
    await expect.element(bold).toHaveAttribute('aria-pressed', 'true');
    await screen.getByRole('button', { name: 'Right' }).click();
    await expect.element(screen.getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ fontWeight: '700', textAlign: 'right' });
    await screen.getByRole('combobox', { name: 'Font' }).selectOptions('Archivo Narrow');
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ fontFamily: '"Archivo Narrow"' });
  });

  it('shows the fitted size, and a chosen size under None', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Fit me');

    await expect.element(screen.getByText(/^12 pt \(fitted \d+(\.\d)? pt\)$/)).toBeVisible();
    await screen.getByRole('button', { name: 'None' }).click();
    await screen.getByRole('combobox', { name: 'Size' }).selectOptions('14');
    await expect.element(screen.getByText('14 pt', { exact: true })).toBeVisible();
    await screen.getByRole('button', { name: 'Larger (A+)' }).click();
    await expect.element(screen.getByRole('combobox', { name: 'Size' })).toHaveValue('16');
  });

  it('warns with an amber chip when text is clipped, without blocking Print', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Too big');
    await screen.getByRole('button', { name: 'None' }).click();
    await screen.getByRole('combobox', { name: 'Size' }).selectOptions('72');

    await expect.element(screen.getByRole('button', { name: 'Text is clipped' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('switches tape length between Auto and Fixed, clamping to 4.00 cm', async () => {
    const screen = await renderApp();
    const length = screen.getByRole('textbox', { name: 'Length in cm' });
    await expect.element(length).toHaveAttribute('readonly');

    await screen.getByRole('button', { name: 'Fixed' }).click();
    await length.fill('2');
    await length.element().dispatchEvent(new Event('change', { bubbles: true }));
    await expect.element(length).toHaveValue('4.00');

    await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Length in cm' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('combobox', { name: 'Tape type' })).not.toBeInTheDocument();
  });

  it('keeps the Draft across a reload', async () => {
    const first = await renderApp();
    await first.getByRole('textbox', { name: 'Label text' }).fill('Kept\ntext');
    await first.getByRole('button', { name: 'Italic' }).click();
    await first.unmount();

    const second = await renderApp();
    await expect.element(second.getByRole('textbox', { name: 'Label text' })).toHaveValue('Kept\ntext');
    await expect.element(second.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ fontStyle: 'italic' });
  });

  it('draws cm rulers along the top and left edges', async () => {
    const screen = await renderApp();

    await expect.element(screen.getByTestId('ruler-along')).toBeVisible();
    await expect.element(screen.getByTestId('ruler-across')).toBeVisible();
  });
});

/** Sets a range input as a drag would. */
function slide(slider: Element, value: number): void {
  if (!(slider instanceof HTMLInputElement)) {
    throw new Error('not an input');
  }
  slider.value = String(value);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Image', () => {
  it('adds an Image from the toolbar, shows it on the label and prints it without text', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: /^12 mm tape/ }).click();

    await screen.getByLabelText('Image…').upload(await pictureFile());

    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    // Two pixels across 12 mm tape: 128 × 64 dots, 18.1 mm, so the tape stays at the 4 cm minimum.
    await expect.poll(receivedJobs).toEqual([
      expect.objectContaining({ query: expect.objectContaining({ media: 'tape-12', rows: '283' }), bytes: 8 * 283 }),
    ]);
  });

  it('moves the Image to the other end, resizes it, dithers it as a photo and deletes it', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: /^12 mm tape/ }).click();
    await screen.getByLabelText('Image…').upload(await pictureFile());

    await screen.getByRole('button', { name: 'Image at the right end' }).click();
    await expect.element(screen.getByRole('button', { name: 'Image at the right end' })).toHaveAttribute('aria-pressed', 'true');
    // 5 mm is 35.4 dots: a one-pixel-high picture takes 35, 4.9 mm.
    slide(screen.getByRole('slider', { name: 'Image height' }).element(), 5);
    await expect.element(screen.getByText('4.9 mm')).toBeVisible();
    await screen.getByRole('button', { name: 'Photo' }).click();
    await expect.element(screen.getByRole('button', { name: 'Photo' })).toHaveAttribute('aria-pressed', 'true');

    await screen.getByRole('button', { name: 'Delete image' }).click();

    await expect.element(screen.getByRole('img', { name: 'Image' })).not.toBeInTheDocument();
    await expect.element(screen.getByLabelText('Image…')).toBeInTheDocument();
  });

  it("says when it can't read a file, keeping the Image it has", async () => {
    const screen = await renderApp();
    await screen.getByLabelText('Image…').upload(await pictureFile());

    await screen.getByLabelText('Replace').upload(new File(['no picture'], 'broken.png', { type: 'image/png' }));

    await expect.element(screen.getByText("Can't read this image")).toBeVisible();
    await expect.element(screen.getByRole('img', { name: 'Image' })).toBeVisible();
  });

  it('forgets the Image on a reload while keeping the text', async () => {
    const first = await renderApp();
    await first.getByRole('textbox', { name: 'Label text' }).fill('Box 3');
    await first.getByLabelText('Image…').upload(await pictureFile());
    first.unmount();

    const again = await renderApp();

    await expect.element(again.getByRole('textbox', { name: 'Label text' })).toHaveValue('Box 3');
    await expect.element(again.getByRole('img', { name: 'Image' })).not.toBeInTheDocument();
  });

  it('shows what runs past the end of the label faded, behind a dashed line that is never printed', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
    // Fit keeps the long text on the label until None draws it at its chosen size.
    await screen.getByRole('textbox', { name: 'Label text' }).fill('W'.repeat(40));
    expect(screen.container.querySelector('.label-end')).toBeNull();

    await screen.getByRole('button', { name: 'None' }).click();

    await expect.poll(() => screen.container.querySelectorAll('.label-end').length).toBe(2);
    expect(screen.container.querySelector('.overflow')).not.toBeNull();
  });
});

const ADDRESS = mediaById('paper-28x89');

function boxedText(id: string, text: string, box: Box, changes: Partial<TextElement> = {}): TextElement {
  return { ...textTemplateText(id, { ...NEW_TEXT_FORMAT, text, fit: 'none' }, ADDRESS), box, locked: false, ...changes };
}

function line(id: string, box: Box, changes: Partial<LineElement> = {}): LineElement {
  return { id, kind: 'line', box, locked: false, orientation: 'horizontal', style: 'solid', ...changes };
}

/** Opens the App on the Address label with these Elements in its Draft. Elements only come from the Draft so far. */
async function openWith(...elements: DesignElement[]) {
  harness.settings.saveDraft({ elements, tapeLength: NEW_TAPE_LENGTH }, ADDRESS);
  const screen = await renderApp();
  await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
  return screen;
}

describe('Several Elements on one label', () => {
  // Address: printable 5.842–87.376 mm along, 1.524–26.839 mm across.
  const fits = boxedText('fits', 'Ok', { x: 10, y: 3, w: 30, h: 8 }, { fit: 'fit' });
  const first = boxedText('first', 'Keller', { x: 10, y: 14, w: 4, h: 2 });
  const second = boxedText('second', 'Regal', { x: 50, y: 14, w: 4, h: 2 });

  it('counts the Elements on one chip and outlines each of them in amber', async () => {
    const screen = await openWith(fits, first, second);

    await expect.element(screen.getByRole('button', { name: 'Text is clipped (2)' })).toBeVisible();
    expect(screen.container.querySelectorAll('.warn-outline')).toHaveLength(2);
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('selects the first Element a chip names, so the toolbar and canvas edit it', async () => {
    const screen = await openWith(fits, first, second);
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Ok');

    await screen.getByRole('button', { name: 'Text is clipped (2)' }).click();

    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Keller');
  });

  it('warns about an Element outside the printable area and shows the part past the label faded', async () => {
    const screen = await openWith(fits, line('cut', { x: 60, y: 20, w: 40, h: 0.5 }));

    await expect.element(screen.getByRole('button', { name: 'Element is outside the printable area' })).toBeVisible();
    expect(screen.container.querySelectorAll('.label-end')).toHaveLength(1);
    expect(screen.container.querySelector('.overflow .label-line')).not.toBeNull();
  });

  it('draws Lines in their style, and every Text, in list order', async () => {
    const screen = await openWith(fits, line('cut', { x: 10, y: 20, w: 60, h: 0.5 }, { style: 'dashed' }), boxedText('other', 'Fach 2', { x: 50, y: 3, w: 30, h: 8 }));

    const drawn = [...screen.container.querySelectorAll<HTMLElement>('.label .element')].map((element) => element.dataset['element']);
    expect(drawn).toEqual(['fits', 'cut', 'other']);
    expect(screen.container.querySelector('.label .label-line.dashed')).not.toBeNull();
    expect(screen.container.querySelector('.label [data-element="other"]')?.textContent).toBe('Fach 2');
  });

  it('draws inverted Text as tape-coloured text on an ink-coloured box', async () => {
    const screen = await openWith(boxedText('inverted', 'Muster', { x: 10, y: 3, w: 40, h: 10 }, { invert: true, fit: 'fit' }));

    const box = screen.container.querySelector<HTMLElement>('.label [data-element="inverted"]')!;
    expect(getComputedStyle(box).backgroundColor).toBe('rgb(17, 17, 17)');
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });

  it('keeps the placeholder of an empty inverted Text in ink until it has a box to stand out on', async () => {
    const screen = await openWith(boxedText('inverted', '', { x: 10, y: 3, w: 40, h: 10 }, { invert: true }));

    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveStyle({ color: 'rgb(17, 17, 17)' });
  });

  it('lets clicks through Elements drawn over the edited Text', async () => {
    const screen = await openWith(fits, line('over', { x: 10, y: 6, w: 30, h: 2 }), boxedText('cover', 'Fach', { x: 10, y: 3, w: 30, h: 8 }));

    for (const id of ['over', 'cover']) {
      const shape = screen.container.querySelector<HTMLElement>(`.label [data-element="${id}"]`)!;
      expect(getComputedStyle(shape).pointerEvents).toBe('none');
    }
  });

  it('marks the 2.6 mm inset with a guide', async () => {
    const screen = await openWith(fits);

    expect(screen.container.querySelector('.label .inset-guide')).not.toBeNull();
  });

  it('prints a Line on its own', async () => {
    const screen = await openWith(boxedText('blank', ' ', { x: 10, y: 3, w: 30, h: 8 }), line('cut', { x: 10, y: 20, w: 60, h: 0.5 }));

    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });
});

describe('Print blockers and printer status', () => {
  it('disables Print for empty text', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('   ');

    await expect.element(screen.getByText('Nothing to print: fill in the label or add something')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeDisabled();
  });

  it.each([
    ['offline', 'Device offline'],
    ['disconnected', 'Printer disconnected'],
    ['busy', 'Printer busy'],
  ] as const)('blocks Print when the device is %s', async (scenario, text) => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();

    script(scenario);

    await expect.element(screen.getByRole('status').getByText(text)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeDisabled();
  });

  it('shows a missing cassette ahead of time without blocking', async () => {
    script('no-cassette');
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');

    await expect.element(screen.getByRole('status').getByText('No tape cassette')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('translates an API error code from Print', async () => {
    const busy = () => new Response(JSON.stringify({ error: 'busy' }), { status: 409 });
    const screen = await renderApp({ fetch: fakeFetch((request) => (request.method === 'POST' ? busy() : undefined)) });
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.element(screen.getByText('Print not started: Printer busy')).toBeVisible();
  });
});

describe('Settings panel', () => {
  it('opens from the gear with Language, Editor and About, and closes with ✕', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();

    const panel = screen.getByRole('dialog', { name: 'Settings' });
    await expect.element(panel.getByRole('heading', { name: 'Language' })).toBeVisible();
    await expect.element(panel.getByRole('radio', { name: 'English' })).toBeChecked();
    await expect.element(panel.getByRole('radio', { name: 'Deutsch' })).not.toBeChecked();
    await expect.element(panel.getByRole('checkbox', { name: 'Show rulers' })).toBeChecked();
    await expect.element(panel.getByText('142-gabc1234')).toBeVisible();
    expect(panel.getByRole('link', { name: 'Source code on GitHub' }).element().getAttribute('href')).toMatch(/^https:\/\/github\.com\//);

    await panel.getByRole('button', { name: 'Close settings' }).click();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the font licences', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    const panel = screen.getByRole('dialog', { name: 'Settings' });
    await panel.getByText('Arimo', { exact: true }).click();

    await expect.element(panel.getByText(/SIL OPEN FONT LICENSE/i).first()).toBeVisible();
  });

  it('closes with a tap outside', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    await screen.getByTestId('settings-backdrop').click({ position: { x: 10, y: 300 } });

    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });

  it('hides the rulers and remembers it', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    await screen.getByRole('checkbox', { name: 'Show rulers' }).click();

    await expect.element(screen.getByTestId('ruler-along')).not.toBeInTheDocument();
    expect(harness.settings.showRulers()).toBe(false);
  });

  it('switches the language and remembers the choice', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    await screen.getByRole('radio', { name: 'Deutsch' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Einstellungen' })).toBeVisible();
    expect(harness.settings.language()).toBe('de');
    // App sets lang in an effect, which can run a frame after the dialog title has switched.
    await expect.poll(() => document.documentElement.lang).toBe('de');
  });
});

describe('Settings: Device', () => {
  async function openDevice() {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    const device = screen.getByRole('region', { name: 'Device' });
    await expect.element(device.getByRole('textbox', { name: 'Hostname' })).toHaveValue('dymo');
    return { screen, device };
  }

  it('shows the hostname, IP, Wi-Fi with its signal and the MAC', async () => {
    const { device } = await openDevice();

    await expect.element(device.getByText('192.0.2.10')).toBeVisible();
    await expect.element(device.getByText('ExampleWifi')).toBeVisible();
    await expect.element(device.getByText('−58 dBm')).toBeVisible();
    await expect.element(device.getByLabelText('Signal 4 of 4')).toBeVisible();
    await expect.element(device.getByText('00:00:5e:00:53:01')).toBeVisible();
  });

  it('saves a new hostname and links to it', async () => {
    const { device } = await openDevice();

    await device.getByRole('textbox', { name: 'Hostname' }).fill('shelf-printer');
    await device.getByRole('button', { name: 'Save' }).click();

    await expect.element(device.getByRole('link', { name: 'http://shelf-printer.local' })).toHaveAttribute('href', 'http://shelf-printer.local/');
    const info = (await (await harness.fake.handle(new Request('http://fake/api/device'))).json()) as { hostname: string };
    expect(info.hostname).toBe('shelf-printer');
  });

  it('says why a hostname is refused', async () => {
    const { device } = await openDevice();

    await device.getByRole('textbox', { name: 'Hostname' }).fill('Shelf Printer');
    await device.getByRole('button', { name: 'Save' }).click();

    await expect.element(device.getByText('Not a valid hostname')).toBeVisible();
  });

  it('forgets the Wi-Fi only after the confirmation', async () => {
    const { screen, device } = await openDevice();

    await device.getByRole('button', { name: 'Forget Wi-Fi' }).click();
    const confirm = screen.getByRole('alertdialog');
    await expect.element(confirm.getByText('The device will leave the network and open DYMO-Setup-5301.')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
    expect((await harness.fake.handle(new Request('http://fake/api/device'))).status).toBe(200);

    await device.getByRole('button', { name: 'Forget Wi-Fi' }).click();
    await screen.getByRole('alertdialog').getByRole('button', { name: 'Forget Wi-Fi' }).click();

    await expect.element(device.getByText('The device is leaving the network. Join DYMO-Setup-5301 to set up Wi-Fi again.')).toBeVisible();
    await expect(harness.fake.handle(new Request('http://fake/api/device'))).rejects.toThrow(TypeError);
  });

  it('locks the hostname and Forget Wi-Fi while printing', async () => {
    script('busy');
    const { device } = await openDevice();

    await expect.element(device.getByText('Wait until printing finishes')).toBeVisible();
    await expect.element(device.getByRole('textbox', { name: 'Hostname' })).toBeDisabled();
    await expect.element(device.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect.element(device.getByRole('button', { name: 'Forget Wi-Fi' })).toBeDisabled();
  });

  it('says so when the device does not answer', async () => {
    const screen = await renderApp({ fetch: fakeFetch((request) => (new URL(request.url).pathname === '/api/device' ? new Response(null, { status: 500 }) : undefined)) });
    await screen.getByRole('button', { name: 'Settings' }).click();

    await expect.element(screen.getByRole('region', { name: 'Device' }).getByText('The device is not reachable.')).toBeVisible();
  });
});

describe('Languages', () => {
  it('takes the language from navigator.languages, with F/K/U and German numbers', async () => {
    const screen = await renderApp({ languages: ['de-DE', 'en'] });
    await screen.getByRole('textbox', { name: 'Etikettentext' }).fill('Test');

    await expect.element(screen.getByRole('button', { name: 'Drucken', exact: true })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Fett' })).toHaveTextContent('F');
    await expect.element(screen.getByRole('button', { name: 'Kursiv' })).toHaveTextContent('K');
    await expect.element(screen.getByRole('textbox', { name: 'Länge in cm' })).toHaveValue('4,00');
    await expect.element(screen.getByText('1 Etikett wird gedruckt.')).toBeVisible();
  });

  it('prefers the remembered choice over navigator.languages', async () => {
    harness.settings.setLanguage('en');
    const screen = await renderApp({ languages: ['de-DE'] });

    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeVisible();
  });
});

describe('Review fixes', () => {
  it('keeps half-typed copies and length through status polls', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Fixed' }).click();
    // Each field is checked while it still has focus: leaving a field commits it.
    await screen.getByRole('textbox', { name: 'Length in cm' }).fill('12.5');
    await pause(150);
    await expect.element(screen.getByRole('textbox', { name: 'Length in cm' })).toHaveValue('12.5');

    await screen.getByRole('spinbutton', { name: 'Copies' }).fill('25');
    await pause(150);
    await expect.element(screen.getByRole('spinbutton', { name: 'Copies' })).toHaveValue(25);
  });

  it('steps A+ from the chosen size under Shrink to fit', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('A long line that has to shrink');
    await screen.getByRole('button', { name: 'None' }).click();
    await screen.getByRole('combobox', { name: 'Size' }).selectOptions('24');
    await screen.getByRole('button', { name: 'Shrink to fit' }).click();

    await screen.getByRole('button', { name: 'Larger (A+)' }).click();

    await expect.element(screen.getByText(/^26 pt \(fitted/)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Shrink to fit' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers no second Print once a job is accepted, before the next poll', async () => {
    const screen = await renderApp({ pollMs: 60_000 });
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    const print = screen.getByRole('button', { name: 'Print', exact: true });
    await expect.element(print).toBeEnabled();

    await print.click();

    await expect.poll(receivedJobs).toHaveLength(1);
    await expect.element(screen.getByText('Printing 1 of 1')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).not.toBeInTheDocument();
  });

  it('returns focus to the gear when Settings closes', async () => {
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Settings' }).click();
    await screen.getByRole('button', { name: 'Close settings' }).click();

    await expect.element(screen.getByRole('button', { name: 'Settings' })).toHaveFocus();
  });
});
