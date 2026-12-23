import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { DeviceInfo } from './api/DeviceInfo.ts';
import type { Job } from './api/Job.ts';
import type { Status } from './api/Status.ts';
import { loadBundledFonts } from './fonts/loadBundledFonts.ts';
import { fakeFetch, harness, pause, receivedJobs, renderApp } from './testing/appHarness.tsx';

type Screen = Awaited<ReturnType<typeof renderApp>>;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

/** A fetch whose `GET /api/device` reports this Last printed Media, once `reply` resolves. */
function withLastMedia(lastMedia: DeviceInfo['lastMedia'], reply: Promise<void> = Promise.resolve()): typeof fetch {
  return fakeFetch((request) => (new URL(request.url).pathname === '/api/device' ? deviceReply(lastMedia, reply) : undefined));
}

async function deviceReply(lastMedia: DeviceInfo['lastMedia'], reply: Promise<void>): Promise<Response> {
  const device: DeviceInfo = {
    version: '142-gabc1234',
    hostname: 'dymo',
    ip: '192.0.2.10',
    ssid: 'ExampleWifi',
    rssi: -58,
    mac: '00:00:5e:00:53:01',
    ntp: { configured: '', inUse: 'pool.ntp.org', lastSyncAgoS: null },
    lastMedia,
  };
  await reply;
  return new Response(JSON.stringify(device), { status: 200 });
}

describe('Last printed Media', () => {
  it('opens on the Media and Tape type of the printer that printed last', async () => {
    const screen = await renderApp({ fetch: withLastMedia({ label: 'paper-36x89', tape: { media: 'tape-12', tapeType: 10 }, latest: 'tape' }) });

    await expect.element(screen.getByRole('button', { name: /^12 mm tape/ })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(screen.getByRole('combobox', { name: 'Tape type' })).toHaveValue('10');
  });

  it('falls back to the first paper size for a label slug no longer in the catalogue', async () => {
    const screen = await renderApp({ fetch: withLastMedia({ label: 'paper-1x1', latest: 'label' }) });

    await expect.element(screen.getByRole('button', { name: /Address · 28 × 89 mm/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('never overrides a Media picked before the device answered', async () => {
    let answer = (): void => undefined;
    const reply = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const screen = await renderApp({ fetch: withLastMedia({ label: 'paper-36x89', latest: 'label' }, reply) });

    await screen.getByRole('button', { name: /^19 mm tape/ }).click();
    answer();
    await pause(100);

    await expect.element(screen.getByRole('button', { name: /^19 mm tape/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('never switches Media under a job printed before the device answered', async () => {
    let answer = (): void => undefined;
    const reply = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const screen = await renderApp({ fetch: withLastMedia({ label: 'paper-36x89', latest: 'label' }, reply) });
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    await expect.poll(receivedJobs).toHaveLength(1);

    answer();
    await pause(100);

    await expect.element(screen.getByRole('button', { name: /^6 mm tape/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

/** Another device starts a job on the fake: 12 mm tape, `copies` copies. */
async function printFromAnotherDevice(copies: number): Promise<void> {
  const rows = 10;
  await harness.fake.handle(
    new Request(`http://fake/api/print?printer=tape&bytesPerRow=8&rows=${rows}&copies=${copies}&media=tape-12&tapeType=0`, {
      method: 'POST',
      body: new Uint8Array(8 * rows),
    }),
  );
}

/** Steps copies up with + from 1, so the value is committed before Print is pressed. */
async function setCopies(screen: Screen, copies: number): Promise<void> {
  for (let n = 1; n < copies; n += 1) {
    await screen.getByRole('button', { name: 'More copies' }).click();
  }
  await expect.element(screen.getByRole('spinbutton', { name: 'Copies' })).toHaveValue(copies);
}

async function jobOnDevice(): Promise<Job | null> {
  return ((await (await harness.fake.handle(new Request('http://fake/api/status?printer=tape&now=1'))).json()) as Status).job;
}

describe('Tape: waiting for media', () => {
  it('asks for tape in a modal dialog, and Cancel discards the waiting job', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    const dialog = screen.getByRole('dialog', { name: 'Insert tape' });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText(/Please insert tape\. Once inserted, print will start\./)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).not.toBeInTheDocument();
    expect(await jobOnDevice()).toMatchObject({ state: 'cancelled', copiesSent: 0 });
  });

  it('keeps keyboard focus inside, and hands it back to Print when it closes', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    const cancel = screen.getByRole('dialog').getByRole('button', { name: 'Cancel' });
    await expect.element(cancel).toHaveFocus();

    await userEvent.keyboard('{Tab}');
    await expect.element(cancel).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toHaveFocus();
  });

  it('shows the waiting job on every open device, and starts once the cassette goes in', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await printFromAnotherDevice(1);

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).toBeVisible();
    await expect.element(screen.getByRole('dialog').getByRole('button', { name: 'Cancel' })).toBeVisible();
    harness.fake.setScenario('ready');

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).not.toBeInTheDocument();
  });

  it('shows on this device too while its own job waits, above the progress', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).toBeVisible();
    harness.fake.setScenario('ready');
    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).not.toBeInTheDocument();
  });

  it('has no timeout', async () => {
    harness.fake.setScenario('no-cassette');
    const screen = await renderApp();
    await printFromAnotherDevice(1);
    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).toBeVisible();

    await pause(1500);

    await expect.element(screen.getByRole('dialog', { name: 'Insert tape' })).toBeVisible();
  });
});

describe('Progress', () => {
  it('turns Print into "Printing n of N" with Cancel, and greys out copies', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await setCopies(screen, 3);
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.element(screen.getByText('Printing 1 of 3')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    await expect.element(screen.getByRole('button', { name: 'More copies' })).toBeDisabled();
    await expect.element(screen.getByRole('spinbutton', { name: 'Copies' })).toBeDisabled();
    harness.advance(1000);
    await expect.element(screen.getByText('Printing 2 of 3')).toBeVisible();
  });

  it('Cancel stops after the copy in flight; the grey banner has Dismiss only and copies keep their value', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await setCopies(screen, 3);
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    harness.advance(1500);
    await expect.element(screen.getByText('Printing 2 of 3')).toBeVisible();

    await screen.getByRole('button', { name: 'Cancel' }).click();
    // Copy 2 was in flight: it finishes, copy 3 never starts.
    await expect.element(screen.getByText('Printing 2 of 3')).toBeVisible();
    harness.advance(500);

    const banner = screen.getByRole('alert');
    await expect.element(banner.getByText('Cancelled: 2 of 3 printed')).toBeVisible();
    await expect.element(banner.getByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('spinbutton', { name: 'Copies' })).toHaveValue(3);
    await banner.getByRole('button', { name: 'Dismiss' }).click();
    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
  });

  it('answers Cancel at once with a greyed-out "Cancelling…" until the copy in flight is done', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await setCopies(screen, 3);
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    harness.advance(1500);
    await expect.element(screen.getByText('Printing 2 of 3')).toBeVisible();

    await screen.getByRole('button', { name: 'Cancel' }).click();

    await expect.element(screen.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    harness.advance(500);
    await expect.element(screen.getByRole('alert').getByText('Cancelled: 2 of 3 printed')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Cancelling…' })).not.toBeInTheDocument();
  });

  it('shows only "Printer busy" on a device that did not send the job', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await printFromAnotherDevice(3);

    await expect.element(screen.getByRole('contentinfo').getByText('Printer busy', { exact: true }).first()).toBeVisible();
    await expect.element(screen.getByText(/labels? will be printed/)).not.toBeInTheDocument();
    await expect.element(screen.getByText(/^Printing/)).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeDisabled();
  });
});

/** Address labels, "Shelf 3", `copies` copies, then Print. */
async function printLabels(screen: Screen, copies: number): Promise<void> {
  await screen.getByRole('button', { name: /Address · 28 × 89 mm/ }).click();
  await screen.getByRole('textbox', { name: 'Label text' }).fill('Shelf 3');
  await setCopies(screen, copies);
  await screen.getByRole('button', { name: 'Print', exact: true }).click();
}

describe('Failure', () => {
  it('paper-out: shows the red banner with Retry, which re-sends the snapshot for the copies not printed', async () => {
    harness.fake.setScenario('paper-out');
    const screen = await renderApp();
    await printLabels(screen, 3);

    const banner = screen.getByRole('alert');
    await expect.element(banner.getByText('Out of labels: 3 of 3 labels not printed')).toBeVisible();
    await expect.element(banner.getByRole('button', { name: 'Dismiss' })).toBeVisible();
    harness.fake.setScenario('ready');
    await banner.getByRole('button', { name: 'Retry' }).click();

    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
    const [first, retried] = await receivedJobs();
    expect(retried).toEqual({ ...first, query: { ...first?.query, copies: '3' } });
  });

  it('printer-disconnected: Retry sends only copies − copiesSent; the copy that failed counts as not sent', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await setCopies(screen, 3);
    await screen.getByRole('button', { name: 'Print', exact: true }).click();
    harness.advance(1500);
    await expect.element(screen.getByText('Printing 2 of 3')).toBeVisible();

    harness.fake.setScenario('disconnected');
    const banner = screen.getByRole('alert');
    await expect.element(banner.getByText('Printer disconnected: 2 of 3 labels not printed')).toBeVisible();
    await expect.element(banner.getByRole('button', { name: 'Retry' })).toBeDisabled();
    harness.fake.setScenario('ready');
    await banner.getByRole('button', { name: 'Retry' }).click();

    await expect.poll(async () => (await receivedJobs()).map((job) => job.query['copies'])).toEqual(['3', '2']);
  });

  it('offers no Retry when every copy was sent before the failure', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await printLabels(screen, 1);
    // The copy is sent; the 450 Duo is unplugged during the settle window.
    harness.advance(1500);
    await expect.element(screen.getByText('Printing 1 of 1')).toBeVisible();

    harness.fake.setScenario('disconnected');

    const banner = screen.getByRole('alert');
    await expect.element(banner.getByText('Printer disconnected: 0 of 1 label not printed')).toBeVisible();
    await expect.element(banner.getByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('drops the banner and the snapshot on any edit to the Design', async () => {
    harness.fake.setScenario('paper-out');
    const screen = await renderApp();
    await printLabels(screen, 1);
    await expect.element(screen.getByRole('alert')).toBeVisible();

    await screen.getByRole('button', { name: 'Bold' }).click();

    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
  });

  it('drops the banner on a change of Media', async () => {
    harness.fake.setScenario('paper-out');
    const screen = await renderApp();
    await printLabels(screen, 1);
    await expect.element(screen.getByRole('alert')).toBeVisible();

    await screen.getByRole('button', { name: /^Large address/ }).click();

    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
  });

  it('shows no banner on a device that did not send the job', async () => {
    harness.reset({ manualClock: true });
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Test');
    await printFromAnotherDevice(3);
    await expect.element(screen.getByRole('contentinfo').getByText('Printer busy', { exact: true }).first()).toBeVisible();

    harness.fake.setScenario('disconnected');
    await expect.element(screen.getByRole('status').getByText('Printer disconnected')).toBeVisible();
    harness.fake.setScenario('ready');

    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Success', () => {
  it('shows ✓ Printed briefly, then resets copies to 1 and keeps the Draft text', async () => {
    const screen = await renderApp();
    await screen.getByRole('textbox', { name: 'Label text' }).fill('Kept');
    await setCopies(screen, 2);
    await screen.getByRole('button', { name: 'Print', exact: true }).click();

    await expect.element(screen.getByRole('button', { name: '✓ Printed' })).toBeVisible();
    await expect.element(screen.getByText('2 labels will be printed.')).toBeVisible();

    await expect.element(screen.getByText('1 label will be printed.')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Print', exact: true })).toBeEnabled();
    await expect.element(screen.getByRole('spinbutton', { name: 'Copies' })).toHaveValue(1);
    await expect.element(screen.getByRole('textbox', { name: 'Label text' })).toHaveValue('Kept');
  });
});
