import { describe, expect, it } from 'vitest';
import { FakeEsp32 } from '../../fake-api/FakeEsp32.ts';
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

  it('forgets the Wi-Fi, after which the device is gone from the network', async () => {
    const api = new DeviceApi(fakeFetch(new FakeEsp32()));

    await api.forgetWifi();

    await expect(api.device()).rejects.toThrow(TypeError);
  });
});
