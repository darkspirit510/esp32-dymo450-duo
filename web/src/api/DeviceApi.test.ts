import { describe, expect, it } from 'vitest';
import { ApiError } from './ApiError.ts';
import { DeviceApi } from './DeviceApi.ts';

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
});
