import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { FakeEsp32 } from '../../fake-api/FakeEsp32.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { fakeFetch, harness, renderApp } from '../testing/appHarness.tsx';

type Screen = Awaited<ReturnType<typeof renderApp>>;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A fetch whose status polls carry no browser time, so the device stays without a time source. */
const withoutBrowserTime = fakeFetch((request) => {
  const url = new URL(request.url);
  if (url.pathname !== '/api/status') {
    return undefined;
  }
  url.searchParams.delete('now');
  return harness.fake.handle(new Request(url, request));
});

async function openSettings(screen: Screen) {
  await screen.getByRole('button', { name: 'Settings' }).click();
  const device = screen.getByRole('region', { name: 'Device' });
  await expect.element(device.getByRole('textbox', { name: 'Hostname' })).toHaveValue('dymo');
  return device;
}

async function openDiagnostics(screen: Screen) {
  await openSettings(screen);
  await screen.getByRole('button', { name: 'Device log and Job history' }).click();
  const view = screen.getByRole('region', { name: 'Diagnostics' });
  await expect.element(view.getByText('Power on')).toBeVisible();
  return view;
}

/** Prints one tape copy on the fake directly and lets it finish. */
async function printOnTheFake(): Promise<void> {
  await harness.fake.handle(
    new Request('http://fake/api/print?printer=tape&bytesPerRow=8&rows=2&copies=1&media=tape-12&tapeType=0', {
      method: 'POST',
      body: new Uint8Array(16),
    }),
  );
  await expect.poll(async () => ((await (await harness.fake.handle(new Request('http://fake/api/status?printer=tape'))).json()) as { busy: boolean }).busy).toBe(false);
}

/** Catches the downloads the page starts: each anchor click with a `download` name, and its file's text. */
function catchDownloads(): { name: string; text: Promise<string> }[] {
  const downloads: { name: string; text: Promise<string> }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, text: fetch(this.href).then((response) => response.text()) });
  });
  return downloads;
}

describe('Settings: Device clock', () => {
  it('saves an NTP server, with Automatic and the server in use while the field is empty', async () => {
    const screen = await renderApp();
    const device = await openSettings(screen);
    const field = device.getByRole('textbox', { name: 'NTP server' });

    await expect.element(field).toHaveValue('');
    await expect.element(field).toHaveAttribute('placeholder', 'pool.ntp.org');
    await expect.element(device.getByText('Automatic')).toBeVisible();

    await field.fill('time.example.com');
    await device.getByRole('button', { name: 'Apply' }).click();

    await expect.element(device.getByText('Saved. The device now syncs its clock with time.example.com.')).toBeVisible();
    const info = (await (await harness.fake.handle(new Request('http://fake/api/device'))).json()) as { ntp: { configured: string } };
    expect(info.ntp.configured).toBe('time.example.com');
  });

  it('says why an NTP server is refused', async () => {
    const screen = await renderApp();
    const device = await openSettings(screen);

    await device.getByRole('textbox', { name: 'NTP server' }).fill('not a server');
    await device.getByRole('button', { name: 'Apply' }).click();

    await expect.element(device.getByText('Not a valid NTP server')).toBeVisible();
  });

  it('keeps the NTP server editable while printing', async () => {
    harness.fake.setScenario('busy');
    const screen = await renderApp();
    const device = await openSettings(screen);

    await expect.element(device.getByText('Wait until printing finishes')).toBeVisible();
    await expect.element(device.getByRole('textbox', { name: 'NTP server' })).toBeEnabled();
  });

  it('shows the time from the browser until NTP syncs', async () => {
    const screen = await renderApp();
    const device = await openSettings(screen);

    await expect.element(device.getByText('From browser')).toBeVisible();
  });

  it('shows the NTP server and how long ago it synced', async () => {
    harness.fake.syncNtp(Date.now());
    const screen = await renderApp();
    const device = await openSettings(screen);

    await expect.element(device.getByText(/^Synced via NTP \(pool\.ntp\.org\) · .+ ago$/)).toBeVisible();
  });

  it('shows Unknown with no time source', async () => {
    const screen = await renderApp({ fetch: withoutBrowserTime });
    const device = await openSettings(screen);

    await expect.element(device.getByText('Unknown')).toBeVisible();
  });
});

describe('Settings: Diagnostics', () => {
  it('opens as a sub-view with the reset reason, uptime, Device log and Job history, and goes back', async () => {
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await expect.element(view.getByText('Last restart')).toBeVisible();
    await expect.element(view.getByText('Uptime')).toBeVisible();
    await expect.element(view.getByText('No Print jobs since the device started.')).toBeVisible();
    await expect.element(view.getByText('fake ESP32 booted')).toBeVisible();

    await view.getByRole('button', { name: 'Back to Settings' }).click();

    await expect.element(screen.getByRole('region', { name: 'Device' })).toBeVisible();
  });

  it.each([
    ['the default viewport', null],
    ['a phone', [390, 844]],
  ] as const)('keeps a long tag from squeezing the message into one letter per line on %s', async (_, viewport) => {
    if (viewport !== null) {
      await page.viewport(...viewport);
    }
    harness.fake.log('info', 'wifi:Init management short buff', 'a message long enough to wrap normally across the width that is left');
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    const message = view.getByText('a message long enough to wrap normally across the width that is left');
    await expect.element(message).toBeVisible();
    expect(message.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(120);
  });

  it('shows each Device log line as time, level and tag, with the message below it across the width', async () => {
    await page.viewport(390, 844);
    harness.fake.log('info', 'wifi', 'a message long enough to wrap normally across the width that is left');
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    const entry = view.getByRole('list', { name: 'Device log' }).getByRole('listitem').filter({ hasText: 'a message long enough' });
    const head = entry.getByText('wifi', { exact: true });
    const message = entry.getByText('a message long enough to wrap normally across the width that is left');
    await expect.element(message).toBeVisible();
    expect(message.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(head.element().getBoundingClientRect().bottom);
    expect(message.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(250);
  });

  it('lists the Job history in a table and keeps the log polling while open', async () => {
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await printOnTheFake();

    const row = view.getByRole('table', { name: 'Job history' }).getByRole('row', { name: /f4ke-1/ });
    await expect.element(row).toBeVisible();
    await expect.element(row.getByText('tape-12')).toBeVisible();
    await expect.element(row.getByText('Done')).toBeVisible();
    await expect.element(row.getByText('1 of 1')).toBeVisible();
    await expect.element(view.getByText('job f4ke-1 done')).toBeVisible();
  });

  it('polls the log only while the view is open', async () => {
    const paths: string[] = [];
    const screen = await renderApp({
      fetch: fakeFetch((request) => {
        paths.push(new URL(request.url).pathname);
        return undefined;
      }),
    });
    await openDiagnostics(screen);
    await screen.getByRole('button', { name: 'Back to Settings' }).click();
    const polled = paths.filter((path) => path === '/api/logs').length;

    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(polled).toBeGreaterThan(0);
    expect(paths.filter((path) => path === '/api/logs').length).toBe(polled);
  });

  it('shows log times relative to now while the device has no time source', async () => {
    const screen = await renderApp({ fetch: withoutBrowserTime });
    const view = await openDiagnostics(screen);

    await expect.element(view.getByRole('listitem').filter({ hasText: 'fake ESP32 booted' }).getByText(/ago$/)).toBeVisible();
  });

  it('says when earlier lines were discarded', async () => {
    harness.fake = new FakeEsp32({ copyMs: 20, settleMs: 20, logCapacity: 3 });
    for (let n = 0; n < 5; n++) {
      harness.fake.setScenario('ready');
    }
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await expect.element(view.getByText('… earlier lines discarded')).toBeVisible();
  });

  it('clears the log when the device restarted (a new bootId)', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    const view = await openDiagnostics(screen);
    await expect.element(view.getByText('scenario no-cassette')).toBeVisible();

    harness.fake = new FakeEsp32({ copyMs: 20, settleMs: 20, bootId: 'b00t' });

    await expect.element(view.getByText('scenario no-cassette')).not.toBeInTheDocument();
    await expect.element(view.getByText('fake ESP32 booted')).toBeVisible();
  });

  it('switches Verbose logging', async () => {
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await view.getByRole('checkbox', { name: 'Verbose logging (until the device restarts)' }).click();

    await expect
      .poll(async () => ((await (await harness.fake.handle(new Request('http://fake/api/diagnostics'))).json()) as { verbose: boolean }).verbose)
      .toBe(true);
    await expect.element(view.getByText('verbose logging on')).toBeVisible();
  });

  it('copies the log as text', async () => {
    const copied: string[] = [];
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text) => {
      copied.push(text);
    });
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await view.getByRole('button', { name: 'Copy log' }).click();

    await expect.element(view.getByText('Log copied')).toBeVisible();
    expect(copied[0]).toMatch(/INFO {2}main: fake ESP32 booted/);
  });

  it('downloads the log as a .txt file built in the browser', async () => {
    const downloads = catchDownloads();
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await view.getByRole('button', { name: 'Download log (.txt)' }).click();

    await expect.poll(() => downloads.length).toBe(1);
    expect(downloads[0]?.name).toBe('dymo-log-f4ke.txt');
    expect(await downloads[0]?.text).toMatch(/main: fake ESP32 booted/);
  });

  it('downloads the last print job, and says when there is none', async () => {
    const downloads = catchDownloads();
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await view.getByRole('button', { name: 'Download last print job' }).click();
    await expect.element(view.getByText('Nothing printed since the device started')).toBeVisible();

    await printOnTheFake();
    await view.getByRole('button', { name: 'Download last print job' }).click();

    await expect.poll(() => downloads.length).toBe(1);
    expect(downloads[0]?.name).toBe('job-f4ke-1-tape-12.bin');
  });

  it('locks only the last print job download while printing', async () => {
    harness.fake.setScenario('busy');
    const screen = await renderApp();
    const view = await openDiagnostics(screen);

    await expect.element(view.getByRole('button', { name: 'Download last print job' })).toBeDisabled();
    await expect.element(view.getByRole('button', { name: 'Download log (.txt)' })).toBeEnabled();
    await expect.element(view.getByRole('checkbox', { name: 'Verbose logging (until the device restarts)' })).toBeEnabled();
  });

  it('translates the reset reason and the log levels', async () => {
    harness.settings.setLanguage('de');
    const screen = await renderApp();
    await screen.getByRole('button', { name: 'Einstellungen' }).click();
    await screen.getByRole('button', { name: 'Geräteprotokoll und Druckauftragsverlauf' }).click();
    const view = screen.getByRole('region', { name: 'Diagnose' });

    await expect.element(view.getByText('Eingeschaltet')).toBeVisible();
    await expect.element(view.getByRole('listitem').filter({ hasText: 'fake ESP32 booted' }).getByText('Info')).toBeVisible();
    // The log line itself stays in the firmware's English.
    await expect.element(view.getByText('fake ESP32 booted')).toBeVisible();
  });
});
