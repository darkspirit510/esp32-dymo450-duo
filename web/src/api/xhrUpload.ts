import type { FirmwareUploader } from './FirmwareUploader.ts';

/** The browser's uploader: XMLHttpRequest, whose upload events give the percentage fetch can't. */
export const xhrUpload: FirmwareUploader = (bytes, onProgress) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/ota/upload');
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.responseType = 'text';
    request.upload.onprogress = (event) => {
      onProgress(event.loaded, event.lengthComputable ? event.total : bytes.length);
    };
    request.onload = () => {
      resolve(new Response(request.status === 204 ? null : request.responseText, { status: request.status }));
    };
    request.onerror = () => reject(new TypeError('Upload failed'));
    request.ontimeout = () => reject(new TypeError('Upload timed out'));
    request.send(bytes);
  });
