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

  it('needs a valid printer and a well-formed now, and ignores everything else', async () => {
    expect(await errorOf(await call('GET', '/api/status'))).toEqual([400, 'bad-request']);
    expect(await errorOf(await call('GET', '/api/status?printer=both'))).toEqual([400, 'bad-request']);
    expect(await errorOf(await call('GET', '/api/status?printer=tape&now=soon'))).toEqual([400, 'bad-request']);
    expect((await call('GET', '/api/status?printer=tape&_')).status).toBe(200);
    expect((await call('GET', '/api/status?t=1&printer=label&t=2&')).status).toBe(200);
  });

  it('takes the browser time while it has no other time source', async () => {
    expect(await status()).toMatchObject({ time: 1795000000000, timeSource: 'browser' });
  });

  it('has no time before the first browser time', async () => {
    expect(await (await call('GET', '/api/status?printer=tape')).json()).toMatchObject({ time: null, timeSource: 'none' });
  });

  it('ignores the browser time once NTP synced, and counts the time since the sync', async () => {
    fake.syncNtp(1795000500000);
    clock += 120_000;

    expect(await status()).toMatchObject({ time: 1795000620000, timeSource: 'ntp' });
    const device = (await (await call('GET', '/api/device')).json()) as DeviceInfo;
    expect(device.ntp).toEqual({ configured: '', inUse: 'pool.ntp.org', lastSyncAgoS: 120 });
  });

  it('can be told over HTTP that NTP synced', async () => {
    expect((await call('POST', '/__fake/ntp-sync', JSON.stringify({ time: 1795000500000 }))).status).toBe(204);

    expect(await status()).toMatchObject({ time: 1795000500000, timeSource: 'ntp' });
  });
});

describe('Last printed Media', () => {
  it('can be scripted, as if that Media had been printed before', async () => {
    fake.setLastMedia({ label: 'paper-54x101', latest: 'label' });

    const device = (await (await call('GET', '/api/device')).json()) as DeviceInfo;
    expect(device.lastMedia).toEqual({ label: 'paper-54x101', latest: 'label' });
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

  describe('checks in the firmware order (spec §12, POST /api/print)', () => {
    function post(query: string, bytes: number): Promise<Response> {
      return call('POST', `/api/print?${query}`, new Uint8Array(bytes));
    }

    it('checks the geometry before the size, and the size before the other parameters', async () => {
      const tooLong = 'printer=tape&bytesPerRow=16&rows=23041&copies=1&media=tape-24&tapeType=0';
      expect(await errorOf(await post(tooLong, 16 * 23041 - 1))).toEqual([400, 'bad-geometry']);
      expect(await errorOf(await post(tooLong.replace('copies=1', 'copies=0'), 16 * 23041))).toEqual([413, 'too-large']);
      expect(await errorOf(await post('printer=tape&bytesPerRow=8&rows=1&copies=0&media=tape-12&tapeType=0', 7))).toEqual([400, 'bad-geometry']);
    });

    it('needs printer, bytesPerRow and rows before it can check the geometry', async () => {
      expect(await errorOf(await post('bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0', 7))).toEqual([400, 'bad-request']);
      expect(await errorOf(await post('printer=tape&rows=1&copies=1&media=tape-12&tapeType=0', 7))).toEqual([400, 'bad-request']);
      expect(await errorOf(await post('printer=tape&bytesPerRow=0&rows=1&copies=1&media=tape-12&tapeType=0', 0))).toEqual([400, 'bad-geometry']);
    });

    it('takes any tapeType the ESC C byte can carry', async () => {
      expect((await post('printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=255', 8)).status).toBe(202);
      clock += COPY_MS;
      expect(await errorOf(await post('printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=256', 8))).toEqual([400, 'bad-request']);
    });

    it.each([
      ['an unknown parameter', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0&colour=red'],
      ['a repeated parameter', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0&copies=2'],
      ['a trailing &', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0&'],
      ['a pair without =', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0&flag'],
      ['the other printer’s parameter', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-12&tapeType=0&pageLength=300'],
      ['a signed number', 'printer=tape&bytesPerRow=8&rows=1&copies=+1&media=tape-12&tapeType=0'],
      ['an uppercase slug', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=Tape-12&tapeType=0'],
      ['an underscore in the slug', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape_12&tapeType=0'],
      ['a bare prefix as slug', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-&tapeType=0'],
      ['a slug over 32 characters', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape-1234567890123456789012345678&tapeType=0'],
      ['a percent-encoded slug', 'printer=tape&bytesPerRow=8&rows=1&copies=1&media=tape%2D12&tapeType=0'],
      ['a zero page length', 'printer=label&bytesPerRow=8&rows=1&copies=1&media=paper-28x89&pageLength=0'],
      ['a page length over 65535', 'printer=label&bytesPerRow=8&rows=1&copies=1&media=paper-28x89&pageLength=65536'],
    ])('answers bad-request for %s', async (_, query) => {
      expect(await errorOf(await post(query, 8))).toEqual([400, 'bad-request']);
    });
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

  it('disconnected: unplugging the 450 Duo fails a running job, keeping the copies sent', async () => {
    await printTape(5);
    clock += 2 * COPY_MS;

    fake.setScenario('disconnected');

    expect(await status()).toMatchObject({ busy: false, job: { state: 'failed', error: 'printer-disconnected', copiesSent: 2 } });
  });

  it('disconnected: unplugging fails a job still waiting for media', async () => {
    fake.setScenario('no-cassette');
    await printTape(1);

    fake.setScenario('disconnected');

    expect((await status()).job).toMatchObject({ state: 'failed', error: 'printer-disconnected', copiesSent: 0 });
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

  it('validates the NTP server as the firmware does: a hostname or an IPv4 address, or empty', async () => {
    const put = (ntpServer: unknown) => call('PUT', '/api/device/ntp-server', JSON.stringify({ ntpServer }));
    expect((await put('')).status).toBe(200);
    expect((await put('Time-A.Example.COM')).status).toBe(200);
    expect((await put('192.0.2.1')).status).toBe(200);
    for (const bad of ['no spaces', 'pool..ntp.org', '-pool.ntp.org', 'pool.ntp.org.', '192.0.2', '192.0.2.256', '192.0.2.01', 'pool.ntp.org:123']) {
      expect(await errorOf(await put(bad))).toEqual([400, 'invalid-ntp-server']);
    }
    expect(await errorOf(await put(12))).toEqual([400, 'bad-request']);
  });

  it('saves the NTP server and uses it, even while busy', async () => {
    fake.setScenario('busy');

    expect((await call('PUT', '/api/device/ntp-server', JSON.stringify({ ntpServer: 'time.example.com' }))).status).toBe(200);

    const device = (await (await call('GET', '/api/device')).json()) as DeviceInfo;
    expect(device.ntp).toEqual({ configured: 'time.example.com', inUse: 'time.example.com', lastSyncAgoS: null });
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

  it('reports the reset reason, uptime, boot, verbose flag and each ended job', async () => {
    await printTape(1);
    clock += COPY_MS;
    await status();

    expect(await (await call('GET', '/api/diagnostics')).json()).toEqual({
      resetReason: 'power-on',
      uptimeMs: COPY_MS,
      bootId: 'f4ke',
      verbose: false,
      jobs: [{ id: 'f4ke-1', printer: 'tape', media: 'tape-12', copies: 1, copiesSent: 1, state: 'done', error: null, uptimeMs: COPY_MS }],
    });
  });

  it('keeps only the last 20 jobs', async () => {
    for (let n = 0; n < 22; n++) {
      await printTape(1);
      clock += COPY_MS;
      await status();
    }

    const jobs = ((await (await call('GET', '/api/diagnostics')).json()) as { jobs: { id: string }[] }).jobs;
    expect(jobs).toHaveLength(20);
    expect(jobs[0]?.id).toBe('f4ke-3');
  });

  it('switches Verbose logging, which adds Debug lines', async () => {
    expect((await call('PUT', '/api/diagnostics/verbose', JSON.stringify({ verbose: true }))).status).toBe(200);
    await printTape(1);
    clock += COPY_MS;
    await status();

    expect(((await (await call('GET', '/api/diagnostics')).json()) as { verbose: boolean }).verbose).toBe(true);
    const logs = (await (await call('GET', '/api/logs?after=0')).json()) as { entries: { level: string }[] };
    expect(logs.entries.some((entry) => entry.level === 'debug')).toBe(true);
    expect(await errorOf(await call('PUT', '/api/diagnostics/verbose', JSON.stringify({ verbose: 'yes' })))).toEqual([400, 'bad-request']);
  });

  it('drops the oldest log lines past its capacity and says how many a reader missed', async () => {
    const small = new FakeEsp32({ now: () => clock, logCapacity: 5 });
    for (let n = 0; n < 10; n++) {
      small.setScenario('ready');
    }

    const logs = (await (await small.handle(new Request('http://dymo.local/api/logs?after=2'))).json()) as {
      bootId: string;
      next: number;
      dropped: number;
      entries: { seq: number }[];
    };
    expect(logs).toMatchObject({ bootId: 'f4ke', next: 11, dropped: 4 });
    expect(logs.entries.map((entry) => entry.seq)).toEqual([7, 8, 9, 10, 11]);
  });

  it('reads the log from the start without after, and refuses an after that is not plain digits', async () => {
    expect(((await (await call('GET', '/api/logs')).json()) as { entries: { seq: number }[] }).entries[0]?.seq).toBe(1);
    expect(await errorOf(await call('GET', '/api/logs?after=-1'))).toEqual([400, 'bad-request']);
  });

  it('gets a new bootId with each boot', async () => {
    const rebooted = new FakeEsp32({ now: () => clock, bootId: 'b00t' });

    expect(((await (await rebooted.handle(new Request('http://dymo.local/api/logs?after=0'))).json()) as { bootId: string }).bootId).toBe('b00t');
  });

  it('answers unknown endpoints with 404', async () => {
    expect((await call('GET', '/api/nothing-here')).status).toBe(404);
  });
});

describe('updates', () => {
  const RESTART_MS = 3000;
  const INSTALL_MS = 2000;

  /** The start of an app image with `version` in its app descriptor, as `firmware.bin` begins. */
  function firmware(version: string): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(4096);
    bytes[0] = 0xe9;
    bytes.set([0x32, 0x54, 0xcd, 0xab], 32);
    bytes.set(new TextEncoder().encode(version), 48);
    bytes.set(new TextEncoder().encode('dymo450duo'), 80);
    return bytes;
  }

  beforeEach(() => {
    fake = new FakeEsp32({ now: () => clock, version: '142-gabc1234', restartMs: RESTART_MS, installMs: INSTALL_MS });
  });

  async function offline(): Promise<boolean> {
    try {
      await status();
      return false;
    } catch (error) {
      return error instanceof TypeError;
    }
  }

  it('checks GitHub on Check now: a newer release is available, none published is no error', async () => {
    expect((await status()).update).toEqual({ available: false, latest: null, checkedAgoS: null });

    fake.setRelease('150');
    clock += 5000;
    const check = await call('POST', '/api/ota/check');

    expect(check.status).toBe(200);
    expect(await check.json()).toEqual({ available: true, latest: '150', checkedAgoS: 0 });
    clock += 60_000;
    expect((await status()).update).toEqual({ available: true, latest: '150', checkedAgoS: 60 });

    fake.setRelease(null);
    expect(await (await call('POST', '/api/ota/check')).json()).toEqual({ available: false, latest: null, checkedAgoS: 0 });
  });

  it('reports an unreachable GitHub only on Check now', async () => {
    fake.setRelease('150', { reachable: false });

    expect(await errorOf(await call('POST', '/api/ota/check'))).toEqual([502, 'ota-no-internet']);
  });

  it('takes an uploaded image, restarts into it and reports the outcome until acknowledged', async () => {
    const upload = await call('POST', '/api/ota/upload', firmware('150-gdef5678'));

    expect(upload.status).toBe(202);
    expect(await offline()).toBe(true);
    clock += RESTART_MS;
    const rebooted = await status();
    expect(rebooted).toMatchObject({ version: '150-gdef5678', busy: false, ota: { state: 'idle' }, lastUpdate: { result: 'ok', version: '150-gdef5678' } });
    expect(rebooted.uptimeMs).toBe(0);

    expect((await call('POST', '/api/ota/ack')).status).toBe(200);
    expect((await status()).lastUpdate).toBeNull();
  });

  it('refuses a file that is no firmware, and any update while a job waits or runs', async () => {
    const fullFlash = firmware('150-gdef5678');
    fullFlash.set([0x50, 0, 0, 0], 32);
    expect(await errorOf(await call('POST', '/api/ota/upload', fullFlash))).toEqual([400, 'ota-wrong-image']);
    expect((await status()).version).toBe('142-gabc1234');

    fake.setScenario('no-cassette');
    expect((await printTape()).status).toBe(202);
    expect(await errorOf(await call('POST', '/api/ota/upload', firmware('150-gdef5678')))).toEqual([409, 'busy']);
    fake.setRelease('150');
    expect(await errorOf(await call('POST', '/api/ota/install'))).toEqual([409, 'busy']);
  });

  it('installs the latest release with progress in the status, busy meanwhile', async () => {
    expect(await errorOf(await call('POST', '/api/ota/install'))).toEqual([400, 'bad-request']);
    fake.setRelease('150');

    expect((await call('POST', '/api/ota/install')).status).toBe(202);
    clock += INSTALL_MS / 2;
    const halfway = await status();
    expect(halfway.busy).toBe(true);
    expect(halfway.ota.state).toBe('downloading');
    expect(halfway.ota.done).toBe(halfway.ota.total / 2);
    expect(await errorOf(await printTape())).toEqual([409, 'busy']);

    clock += INSTALL_MS / 2;
    expect(await offline()).toBe(true);
    clock += RESTART_MS;
    expect(await status()).toMatchObject({ version: '150-gfake000', lastUpdate: { result: 'ok', version: '150-gfake000' }, update: { available: false } });
  });

  it('can roll a new image back, keeping the running Version', async () => {
    fake.setRelease(null, { rollsBack: true });

    await call('POST', '/api/ota/upload', firmware('150-gdef5678'));
    clock += RESTART_MS;

    expect(await status()).toMatchObject({ version: '142-gabc1234', lastUpdate: { result: 'rolled-back', version: '150-gdef5678' } });
  });

  it('is scripted over HTTP too', async () => {
    const scripted = await call('POST', '/__fake/release', JSON.stringify({ latest: '150' }));

    expect(scripted.status).toBe(204);
    expect((await status()).update.available).toBe(true);
  });
});
