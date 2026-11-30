import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { fakeFetch, harness, renderApp } from '../testing/appHarness.tsx';

type Screen = Awaited<ReturnType<typeof renderApp>>;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset({ version: '142-gabc1234' });
});

/** A firmware file whose app descriptor names `version`; `full-flash.bin` when `app` is false. */
function firmwareFile(version: string, app = true): File {
  const bytes = new Uint8Array(8192);
  bytes[0] = 0xe9;
  bytes.set(app ? [0x32, 0x54, 0xcd, 0xab] : [0x50, 0, 0, 0], 32);
  bytes.set(new TextEncoder().encode(version), 48);
  bytes.set(new TextEncoder().encode('dymo450duo'), 80);
  return new File([bytes], app ? 'firmware.bin' : 'full-flash.bin', { type: 'application/octet-stream' });
}

async function openUpdates(screen: Screen) {
  await screen.getByRole('button', { name: /^Settings/ }).click();
  const section = screen.getByRole('region', { name: /^Updates/ });
  await expect.element(section.getByText('142-gabc1234')).toBeVisible();
  return section;
}

async function statusOnTheFake(): Promise<{ lastUpdate: unknown; ota: { error: string | null } }> {
  return (await (await harness.fake.handle(new Request('http://fake/api/status?printer=tape'))).json()) as {
    lastUpdate: unknown;
    ota: { error: string | null };
  };
}

async function updatedOnTheFake(): Promise<unknown> {
  return (await statusOnTheFake()).lastUpdate;
}

describe('Settings: Updates', () => {
  it('shows the running Version and the latest release linked, with Install and a dot only when it is newer', async () => {
    harness.fake.setRelease('150');
    const screen = await renderApp();

    await expect.element(screen.getByRole('button', { name: 'Settings (Update available)' })).toBeVisible();
    const section = await openUpdates(screen);

    await expect.element(section.getByRole('img', { name: 'Update available' })).toBeVisible();
    await expect.element(section.getByRole('link', { name: '150' })).toHaveAttribute(
      'href',
      'https://github.com/darkspirit510/esp32-dymo450-duo/releases/tag/v150',
    );
    await expect.element(section.getByRole('button', { name: 'Install 150' })).toBeEnabled();
    await expect.element(section.getByText(/^Checked /)).toBeVisible();
  });

  it('offers no Install for the running or an older release, nor with none published', async () => {
    harness.fake.setRelease('142');
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await expect.element(section.getByRole('link', { name: '142' })).toBeVisible();
    await expect.element(section.getByRole('button', { name: /^Install/ })).not.toBeInTheDocument();
    await expect.element(section.getByRole('img', { name: 'Update available' })).not.toBeInTheDocument();

    harness.fake.setRelease(null);
    await section.getByRole('button', { name: 'Check now' }).click();
    await expect.element(section.getByText('None published')).toBeVisible();
  });

  it('checks now, and says when GitHub is not reachable', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);
    await expect.element(section.getByText('Not checked yet')).toBeVisible();

    harness.fake.setRelease('150', { reachable: false });
    await section.getByRole('button', { name: 'Check now' }).click();
    await expect.element(section.getByRole('alert')).toHaveTextContent('GitHub is not reachable');

    harness.fake.setRelease('150');
    await section.getByRole('button', { name: 'Check now' }).click();
    await expect.element(section.getByRole('button', { name: 'Install 150' })).toBeVisible();
    await expect.element(section.getByRole('alert')).not.toBeInTheDocument();
  });

  it('installs the latest release behind the overlay, through the restart, then says it updated', async () => {
    // The fake's time stands still, so each step of the update shows until the test moves it on.
    harness.reset({ manualClock: true, version: '142-gabc1234', installMs: 2000, restartMs: 3000 });
    harness.fake.setRelease('150');
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByRole('button', { name: 'Install 150' }).click();

    const overlay = screen.getByRole('alertdialog', { name: "Updating, don't power off" });
    await expect.element(overlay.getByText('Downloading… 0 %')).toBeVisible();
    harness.advance(1000);
    await expect.element(overlay.getByText('Downloading… 50 %')).toBeVisible();
    harness.advance(1000);
    await expect.element(overlay.getByText('Restarting…')).toBeVisible();
    harness.advance(3000);
    const notice = screen.getByRole('alertdialog', { name: 'Updated to 150' });
    await expect.element(notice).toBeVisible();
    await expect.element(overlay).not.toBeInTheDocument();

    await notice.getByRole('button', { name: 'OK' }).click();
    await expect.element(notice).not.toBeInTheDocument();
    await expect.poll(updatedOnTheFake).toBeNull();
  });

  it('uploads a newer firmware file without asking', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));

    await expect.element(screen.getByRole('alertdialog', { name: 'Updated to 150' })).toBeVisible();
  });

  it('asks before an older or the same Version, and Cancel sends nothing', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('141-g1111111'));
    await expect.element(section.getByText('Version 141-g1111111 is older than the running 142-gabc1234. Install it anyway?')).toBeVisible();
    await section.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(section.getByText(/is older than/)).not.toBeInTheDocument();
    expect(await updatedOnTheFake()).toBeNull();

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('142-g2222222'));
    await expect.element(section.getByText('Version 142-g2222222 is already running. Install it again?')).toBeVisible();
    await section.getByRole('button', { name: 'Install', exact: true }).click();
    await expect.element(screen.getByRole('alertdialog', { name: 'Updated to 142' })).toBeVisible();
  });

  it('refuses a file that is no firmware before sending it', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678', false));

    await expect.element(section.getByRole('alert')).toHaveTextContent('This file is not firmware for this device');
    await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
    // The device never saw it: it would have refused it with the same code.
    expect((await statusOnTheFake()).ota.error).toBeNull();
  });

  it('says a firmware file is too large in its own words', async () => {
    const tooLarge = fakeFetch((request) =>
      new URL(request.url).pathname === '/api/ota/upload'
        ? new Response(JSON.stringify({ error: 'too-large' }), { status: 413 })
        : undefined,
    );
    const screen = await renderApp({ fetch: tooLarge });
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));

    await expect.element(section.getByRole('alert')).toHaveTextContent('This file is too large to be firmware');
  });

  it('reloads the page once the device runs the new firmware, since the page came with the old one', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));

    await expect.poll(() => harness.reloads).toBe(1);
  });

  it('shows the same outcome again for a second update', async () => {
    const screen = await renderApp();
    const section = await openUpdates(screen);
    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));
    const notice = screen.getByRole('alertdialog', { name: 'Updated to 150' });
    await notice.getByRole('button', { name: 'OK' }).click();
    await expect.element(notice).not.toBeInTheDocument();

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));
    await section.getByRole('button', { name: 'Install', exact: true }).click();

    await expect.element(screen.getByRole('alertdialog', { name: 'Updated to 150' })).toBeVisible();
  });

  it('reports an update that was rolled back', async () => {
    harness.fake.setRelease(null, { rollsBack: true });
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));

    await expect.element(screen.getByRole('alertdialog', { name: 'Update to 150 failed and was rolled back to 142' })).toBeVisible();
    // Still the firmware this page came with.
    expect(harness.reloads).toBe(0);
  });

  it('locks Install and Upload while busy', async () => {
    harness.fake.setRelease('150');
    harness.fake.setScenario('busy');
    const screen = await renderApp();
    const section = await openUpdates(screen);

    await expect.element(section.getByRole('button', { name: 'Install 150' })).toBeDisabled();
    await expect.element(section.getByLabelText('Upload firmware file')).toBeDisabled();
    await expect.element(section.getByText('Wait until printing finishes')).toBeVisible();
  });

  it('gives Restarting… up after the wait, for the normal offline handling', async () => {
    harness.reset({ version: '142-gabc1234', restartMs: 60_000 });
    const screen = await renderApp({ restartWaitMs: 300 });
    const section = await openUpdates(screen);

    await section.getByLabelText('Upload firmware file').upload(firmwareFile('150-gdef5678'));

    await expect.element(screen.getByText('Restarting…')).toBeVisible();
    await expect.element(screen.getByRole('alertdialog')).not.toBeInTheDocument();
    await expect.element(screen.getByText('Device offline').first()).toBeVisible();
  });
});
