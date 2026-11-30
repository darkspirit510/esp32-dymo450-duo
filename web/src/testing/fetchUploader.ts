import type { FirmwareUploader } from '../api/FirmwareUploader.ts';

/** An uploader over `fetch` for tests: the whole file counts as sent once the request is made. */
export function fetchUploader(fetch: typeof globalThis.fetch): FirmwareUploader {
  return async (bytes, onProgress) => {
    const response = await fetch('/api/ota/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes,
    });
    onProgress(bytes.length, bytes.length);
    return response;
  };
}
