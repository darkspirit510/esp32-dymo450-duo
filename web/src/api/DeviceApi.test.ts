import { describe, expect, it } from 'vitest';
import { FakeEsp32 } from '../../fake-api/FakeEsp32.ts';
import { fetchUploader } from '../testing/fetchUploader.ts';
import { ApiError } from './ApiError.ts';
import { DeviceApi } from './DeviceApi.ts';

/** `fetch` answered by a fake ESP32. */
function fakeFetch(fake: FakeEsp32): typeof fetch {
  return (input, init) => fake.handle(new Request(new URL(String(input), 'http://dymo.local'), init));
}

/** A fetch whose reply never comes, unless the request is aborted. */
const hangingFetch: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
  });

describe('DeviceApi', () => {
  it('gives up on a status poll that never answers', async () => {
    const api = new DeviceApi(hangingFetch, 20);

    await expect(api.status('tape', 1)).rejects.toThrow();
  });

  it('turns an error reply into its code', async () => {
    const api = new DeviceApi(async () => new Response(JSON.stringify({ error: 'busy' }), { status: 409 }));

    await expect(api.print('printer=tape', new Uint8Array(8))).rejects.toEqual(new ApiError('busy'));
  });

  it('reads the device info', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    expect(await api.device()).toMatchObject({ hostname: 'dymo', ip: '192.0.2.10', ssid: 'ExampleWifi', rssi: -58, mac: '00:00:5e:00:53:01' });
  });

  it('sets the hostname', async () => {
    const fake = new FakeEsp32();
    const api = new DeviceApi(fakeFetch(fake));

    await api.setHostname('shelf-printer');

    expect((await api.device()).hostname).toBe('shelf-printer');
    await expect(api.setHostname('-bad-')).rejects.toEqual(new ApiError('invalid-hostname'));
  });

  it('sets and lists Calibration offsets, and says why one is refused', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    expect(await api.calibration()).toEqual({});
    await api.setCalibration('paper-51x89', { across: -12, along: 7 });

    expect(await api.calibration()).toEqual({ 'paper-51x89': { across: -12, along: 7 } });
    await expect(api.setCalibration('tape-12', { across: 22, along: 0 })).rejects.toEqual(new ApiError('out-of-range'));
  });

  it('sets the NTP server, and says why one is refused', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    await api.setNtpServer('time.example.com');

    expect((await api.device()).ntp).toMatchObject({ configured: 'time.example.com', inUse: 'time.example.com' });
    await expect(api.setNtpServer('no spaces')).rejects.toEqual(new ApiError('invalid-ntp-server'));
  });

  it('reads the diagnostics and switches Verbose logging', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    await api.setVerbose(true);

    expect(await api.diagnostics()).toMatchObject({ resetReason: 'power-on', bootId: 'f4ke', verbose: true, jobs: [] });
  });

  it('reads the Device log after a sequence number', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    const first = await api.logs(0);
    const none = await api.logs(first.next);

    expect(first.entries[0]).toMatchObject({ seq: 1, level: 'info', tag: 'main', msg: 'fake ESP32 booted' });
    expect(none).toMatchObject({ bootId: 'f4ke', next: first.next, dropped: 0, entries: [] });
  });

  it('downloads the last print job under its own file name', async () => {
    let now = 1_000_000;
    const fake = new FakeEsp32({ now: () => now, copyMs: 10 });
    const api = new DeviceApi(fakeFetch(fake));
    await expect(api.lastJob()).rejects.toEqual(new ApiError('no-job'));
    await api.print('printer=tape&bytesPerRow=8&rows=2&copies=1&media=tape-12&tapeType=0', new Uint8Array(16));
    now += 10;

    const job = await api.lastJob();

    expect(job.fileName).toBe('job-f4ke-1-tape-12.bin');
    expect(job.bytes.size).toBe(16);
  });

  it('forgets the Wi-Fi, after which the device is gone from the network', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    await api.forgetWifi();

    await expect(api.device()).rejects.toThrow(TypeError);
  });

  it('checks for an update, and says why the check failed', async () => {
    const fake = new FakeEsp32({ version: '142-gabc1234' });
    const api = new DeviceApi(fakeFetch(fake));
    fake.setRelease('150');

    expect(await api.checkUpdate()).toEqual({ available: true, latest: '150', checkedAgoS: 0 });

    fake.setRelease('150', { reachable: false });
    await expect(api.checkUpdate()).rejects.toEqual(new ApiError('ota-no-internet'));
  });

  it('uploads a firmware file through the uploader, with its progress, and says why one is refused', async () => {
    const fake = new FakeEsp32({ version: '142-gabc1234' });
    const sent: number[] = [];
    const api = new DeviceApi(fakeFetch(fake), 3000, fetchUploader(fakeFetch(fake)));

    await expect(api.uploadFirmware(new Uint8Array(4096), (done) => sent.push(done))).rejects.toEqual(new ApiError('ota-wrong-image'));
    expect(sent).toEqual([4096]);

    await api.uploadFirmware(appImage('150-gdef5678'), () => {});
    await expect(api.device()).rejects.toThrow(TypeError);
  });

  it('installs the latest release and acknowledges the outcome', async () => {
    let now = 1_000_000;
    const fake = new FakeEsp32({ now: () => now, version: '142-gabc1234', installMs: 10, restartMs: 10 });
    const api = new DeviceApi(fakeFetch(fake));
    fake.setRelease('150');

    await api.installUpdate();
    now += 20;

    expect((await api.status('tape', now)).lastUpdate).toEqual({ result: 'ok', version: '150-gfake000' });
    await api.ackUpdate();
    expect((await api.status('tape', now)).lastUpdate).toBeNull();
  });
});

/** The start of a firmware image with `version` in its app descriptor. */
function appImage(version: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(4096);
  bytes[0] = 0xe9;
  bytes.set([0x32, 0x54, 0xcd, 0xab], 32);
  bytes.set(new TextEncoder().encode(version), 48);
  return bytes;
}
