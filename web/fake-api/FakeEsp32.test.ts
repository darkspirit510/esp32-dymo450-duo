import { beforeEach, describe, expect, it } from 'vitest';
import type { DeviceInfo } from '../src/api/DeviceInfo.ts';
import type { Status } from '../src/api/Status.ts';
import { FakeEsp32 } from './FakeEsp32.ts';

const COPY_MS = 100;
const SETTLE_MS = 3000;

let clock: number;
let fake: FakeEsp32;

beforeEach(() => {
  clock = 1_000_000;
  fake = new FakeEsp32({ now: () => clock, copyMs: COPY_MS, settleMs: SETTLE_MS });
});

function call(method: string, path: string, body?: BodyInit): Promise<Response> {
  return fake.handle(new Request(`http://dymo.local${path}`, { method, ...(body === undefined ? {} : { body }) }));
}

async function status(printer: 'tape' | 'label' = 'tape'): Promise<Status> {
  return (await (await call('GET', `/api/status?printer=${printer}&now=1795000000000`)).json()) as Status;
}

/** A tape job: 12 mm tape (8 bytes per row), 10 rows. */
function printTape(copies = 2, rows = 10): Promise<Response> {
  return call('POST', `/api/print?printer=tape&bytesPerRow=8&rows=${rows}&copies=${copies}&media=tape-12&tapeType=0`, new Uint8Array(8 * rows));
}

function printLabel(copies = 1): Promise<Response> {
  return call('POST', `/api/print?printer=label&bytesPerRow=38&rows=4&copies=${copies}&media=paper-28x89&pageLength=1051`, new Uint8Array(38 * 4));
}

async function errorOf(response: Response): Promise<[number, string]> {
  return [response.status, ((await response.json()) as { error: string }).error];
}

describe('status', () => {
  it('reads only the printer asked for', async () => {
    const tape = await status('tape');
    expect(tape).toMatchObject({ connected: true, checked: 'tape', tape: { state: 'ready' }, label: { state: 'not-checked' }, busy: false, job: null });

    const label = await status('label');
    expect(label).toMatchObject({ checked: 'label', tape: { state: 'not-checked' }, label: { state: 'ready' } });
  });

  it('takes the browser time while it has no other time source', async () => {
    expect(await status()).toMatchObject({ time: 1795000000000, timeSource: 'browser' });
  });
});

describe('printing', () => {
  it('accepts a job and sends its copies over time', async () => {
    const accepted = await printTape(3);
    expect(accepted.status).toBe(202);
    const { id } = (await accepted.json()) as { id: string };

    expect(await status()).toMatchObject({ busy: true, job: { id, state: 'sending', copies: 3, copiesSent: 0, media: 'tape-12' } });
    clock += 2 * COPY_MS;
    expect((await status()).job).toMatchObject({ state: 'sending', copiesSent: 2 });
    clock += COPY_MS;
    expect(await status()).toMatchObject({ busy: false, job: { state: 'done', copiesSent: 3, error: null } });
  });

  it('records Last printed Media once a copy is printed', async () => {
    await printTape(1);
    clock += COPY_MS;
    await status();

    const device = (await (await call('GET', '/api/device')).json()) as DeviceInfo;
    expect(device.lastMedia).toEqual({ tape: { media: 'tape-12', tapeType: 0 }, latest: 'tape' });
  });

  it('gives each job a new id', async () => {
    const first = ((await (await printTape(1)).json()) as { id: string }).id;
    clock += COPY_MS;
    const second = ((await (await printTape(1)).json()) as { id: string }).id;

    expect(second).not.toBe(first);
  });

  it('rejects a second job while one runs', async () => {
    await printTape();

    expect(await errorOf(await printTape())).toEqual([409, 'busy']);
  });

  it('checks the geometry, the size and the parameters', async () => {
    const short = await call('POST', '/api/print?printer=tape&bytesPerRow=8&rows=10&copies=1&media=tape-12&tapeType=0', new Uint8Array(79));
    const wide = await call('POST', '/api/print?printer=tape&bytesPerRow=17&rows=1&copies=1&media=tape-12&tapeType=0', new Uint8Array(17));
    const huge = await call('POST', '/api/print?printer=tape&bytesPerRow=16&rows=23041&copies=1&media=tape-12&tapeType=0', new Uint8Array(16 * 23041));

    expect(await errorOf(short)).toEqual([400, 'bad-geometry']);
    expect(await errorOf(wide)).toEqual([400, 'bad-geometry']);
    expect(await errorOf(huge)).toEqual([413, 'too-large']);
    expect(await errorOf(await printTape(0))).toEqual([400, 'bad-request']);
    expect(await errorOf(await printTape(100))).toEqual([400, 'bad-request']);
    expect(await errorOf(await call('POST', '/api/print?printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12', new Uint8Array(8)))).toEqual([
      400,
      'bad-request',
    ]);
  });

  it('cancels a running job after the copy in flight', async () => {
    await printTape(5);
    clock += COPY_MS + COPY_MS / 2;

    expect((await call('POST', '/api/print/cancel')).status).toBe(202);
    expect((await status()).job).toMatchObject({ state: 'sending' });
    clock += COPY_MS;
    expect(await status()).toMatchObject({ busy: false, job: { state: 'cancelled', copiesSent: 2 } });
  });

  it('treats cancel with no job as a no-op', async () => {
    expect((await call('POST', '/api/print/cancel')).status).toBe(200);
  });
});

describe('scripted printer states', () => {
  it('no-cassette: a tape job waits for media until the cassette goes in', async () => {
    fake.setScenario('no-cassette');
    expect((await status()).tape.state).toBe('no-cassette');

    await printTape(1);
    clock += 10 * COPY_MS;
    expect(await status()).toMatchObject({ busy: true, job: { state: 'waiting-for-media', copiesSent: 0 } });

    fake.setScenario('ready');
    await status();
    clock += COPY_MS;
    expect((await status()).job).toMatchObject({ state: 'done', copiesSent: 1 });
  });

  it('no-cassette: cancel discards a waiting job', async () => {
    fake.setScenario('no-cassette');
    await printTape(1);

    expect((await call('POST', '/api/print/cancel')).status).toBe(202);
    expect(await status()).toMatchObject({ busy: false, job: { state: 'cancelled', copiesSent: 0 } });
  });

  it('paper-out: a label job fails after the settle window, then the printer shows paper-out', async () => {
    fake.setScenario('paper-out');
    expect((await status('label')).label.state).toBe('ready');

    await printLabel(2);
    clock += 2 * COPY_MS;
    expect((await status('label')).job).toMatchObject({ state: 'sending' });
    clock += SETTLE_MS;
    expect(await status('label')).toMatchObject({ label: { state: 'paper-out' }, job: { state: 'failed', error: 'paper-out', copiesSent: 0 } });
  });

  it('a label job is done only after the settle window', async () => {
    await printLabel(1);
    clock += COPY_MS;
    expect((await status('label')).job?.state).toBe('sending');
    clock += SETTLE_MS;
    expect((await status('label')).job?.state).toBe('done');
  });

  it('busy: another device is printing', async () => {
    fake.setScenario('busy');

    expect((await status()).busy).toBe(true);
    expect(await errorOf(await printTape())).toEqual([409, 'busy']);
  });

  it('offline: every API request fails like an unreachable host', async () => {
    fake.setScenario('offline');

    await expect(status()).rejects.toThrow(TypeError);
  });

  it('disconnected: the 450 Duo is unplugged', async () => {
    fake.setScenario('disconnected');

    expect((await status()).connected).toBe(false);
    expect(await errorOf(await printTape())).toEqual([503, 'printer-disconnected']);
  });

  it('can be scripted over HTTP, even while offline', async () => {
    expect((await call('POST', '/__fake/scenario', JSON.stringify({ scenario: 'offline' }))).status).toBe(204);
    await expect(status()).rejects.toThrow(TypeError);
    expect((await call('POST', '/__fake/scenario', JSON.stringify({ scenario: 'ready' }))).status).toBe(204);
    expect((await status()).connected).toBe(true);
    expect((await call('POST', '/__fake/scenario', JSON.stringify({ scenario: 'on-fire' }))).status).toBe(400);
  });

  it('reports the jobs it received over HTTP, for e2e checks', async () => {
    await printTape(2);

    const jobs = (await (await call('GET', '/__fake/jobs')).json()) as { query: Record<string, string>; bytes: number }[];
    expect(jobs).toEqual([{ query: { printer: 'tape', bytesPerRow: '8', rows: '10', copies: '2', media: 'tape-12', tapeType: '0' }, bytes: 80 }]);
  });
});

describe('device, calibration and diagnostics', () => {
  it('validates the hostname', async () => {
    expect((await call('PUT', '/api/device/hostname', JSON.stringify({ hostname: 'shelf-printer' }))).status).toBe(200);
    expect(((await (await call('GET', '/api/device')).json()) as DeviceInfo).hostname).toBe('shelf-printer');
    expect(await errorOf(await call('PUT', '/api/device/hostname', JSON.stringify({ hostname: '-bad-' })))).toEqual([400, 'invalid-hostname']);
  });

  it('answers a hostname body that is not the expected JSON with bad-request, as the firmware does', async () => {
    expect(await errorOf(await call('PUT', '/api/device/hostname', 'hostname=dymo'))).toEqual([400, 'bad-request']);
    expect(await errorOf(await call('PUT', '/api/device/hostname', JSON.stringify({ hostname: 7 })))).toEqual([400, 'bad-request']);
  });

  it('locks hostname edits and Forget Wi-Fi while busy', async () => {
    fake.setScenario('busy');

    expect(await errorOf(await call('PUT', '/api/device/hostname', JSON.stringify({ hostname: 'shelf-printer' })))).toEqual([409, 'busy']);
    expect(await errorOf(await call('POST', '/api/device/forget-wifi'))).toEqual([409, 'busy']);
  });

  it('Forget Wi-Fi answers 202, then the device leaves the network and keeps its hostname', async () => {
    await call('PUT', '/api/device/hostname', JSON.stringify({ hostname: 'shelf-printer' }));

    expect((await call('POST', '/api/device/forget-wifi')).status).toBe(202);
    await expect(status()).rejects.toThrow(TypeError);

    // Set up again in Setup mode: back on the network under the same name.
    fake.setScenario('ready');
    expect(((await (await call('GET', '/api/device')).json()) as DeviceInfo).hostname).toBe('shelf-printer');
  });

  it('validates the NTP server', async () => {
    expect((await call('PUT', '/api/device/ntp-server', JSON.stringify({ ntpServer: '' }))).status).toBe(200);
    expect(await errorOf(await call('PUT', '/api/device/ntp-server', JSON.stringify({ ntpServer: 'no spaces' })))).toEqual([400, 'invalid-ntp-server']);
  });

  it('stores calibration offsets in range, per printer', async () => {
    expect((await call('PUT', '/api/calibration/tape-12', JSON.stringify({ across: 21, along: 0 }))).status).toBe(200);
    expect(await (await call('GET', '/api/calibration')).json()).toEqual({ 'tape-12': { across: 21, along: 0 } });
    expect(await errorOf(await call('PUT', '/api/calibration/tape-12', JSON.stringify({ across: 22, along: 0 })))).toEqual([400, 'out-of-range']);
    expect(await errorOf(await call('PUT', '/api/calibration/tape-12', JSON.stringify({ across: 0, along: 1 })))).toEqual([400, 'out-of-range']);
    expect(await errorOf(await call('PUT', '/api/calibration/roll-5', JSON.stringify({ across: 0, along: 0 })))).toEqual([400, 'unknown-media']);
  });

  it('serves the last job once there is one', async () => {
    expect(await errorOf(await call('GET', '/api/print/last.bin'))).toEqual([404, 'no-job']);
    const { id } = (await (await printTape(1)).json()) as { id: string };
    expect(await errorOf(await call('GET', '/api/print/last.bin'))).toEqual([409, 'busy']);
    clock += COPY_MS;
    await status();

    const last = await call('GET', '/api/print/last.bin');
    expect(last.status).toBe(200);
    expect(last.headers.get('Content-Disposition')).toBe(`attachment; filename="job-${id}-tape-12.bin"`);
  });

  it('keeps a Job history and a Device log', async () => {
    await printTape(1);
    clock += COPY_MS;
    await status();

    const diagnostics = (await (await call('GET', '/api/diagnostics')).json()) as { resetReason: string; jobs: unknown[] };
    expect(diagnostics.resetReason).toBe('power-on');
    expect(diagnostics.jobs).toHaveLength(1);
    const logs = (await (await call('GET', '/api/logs?after=0')).json()) as { entries: { seq: number }[]; next: number };
    expect(logs.entries.length).toBeGreaterThan(0);
    expect(((await (await call('GET', `/api/logs?after=${logs.next}`)).json()) as { entries: unknown[] }).entries).toEqual([]);
  });

  it('answers unknown endpoints with 404', async () => {
    expect((await call('GET', '/api/nothing-here')).status).toBe(404);
  });
});
