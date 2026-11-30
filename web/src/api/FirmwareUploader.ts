/**
 * Sends a firmware file as the raw body of `POST /api/ota/upload`, reporting the bytes sent so far; resolves to
 * the reply, rejects with a `TypeError` when the connection fails. The browser uses XMLHttpRequest, since fetch
 * reports no upload progress.
 */
export type FirmwareUploader = (bytes: Uint8Array<ArrayBuffer>, onProgress: (sent: number, total: number) => void) => Promise<Response>;
