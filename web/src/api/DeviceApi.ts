import { ApiError } from './ApiError.ts';
import type { CalibrationOffset } from './CalibrationOffset.ts';
import type { DeviceInfo } from './DeviceInfo.ts';
import type { Diagnostics } from './Diagnostics.ts';
import type { Download } from './Download.ts';
import type { FirmwareUploader } from './FirmwareUploader.ts';
import type { PrinterKind } from './Job.ts';
import type { LogPage } from './LogPage.ts';
import type { Status } from './Status.ts';
import { xhrUpload } from './xhrUpload.ts';

/**
 * The ESP32's HTTP API as the Workbench uses it. `fetch` is injected, so the component tests answer
 * it with the fake ESP32. Network failures reject as they come; error replies reject with `ApiError`.
 */
export class DeviceApi {
  constructor(
    private readonly fetch: typeof globalThis.fetch,
    /** A status poll that takes longer counts as failed, so a hung connection reads as offline. */
    private readonly statusTimeoutMs = 3000,
    /** Sends a firmware file; the component tests route it to the fake ESP32. */
    private readonly upload: FirmwareUploader = xhrUpload,
  ) {}

  /** Polls one printer; `now` is the browser clock in epoch ms, the device's time fallback. */
  async status(printer: PrinterKind, now: number): Promise<Status> {
    return (await this.call(`/api/status?printer=${printer}&now=${now}`, {
      method: 'GET',
      signal: AbortSignal.timeout(this.statusTimeoutMs),
    })) as Status;
  }

  /** Device info and Device settings, Last printed Media among them. */
  async device(): Promise<DeviceInfo> {
    return (await this.call('/api/device', { method: 'GET', signal: AbortSignal.timeout(this.statusTimeoutMs) })) as DeviceInfo;
  }

  /** Starts a Print job from `printQuery` and the packed rows; resolves to the job id. */
  async print(query: string, rows: Uint8Array): Promise<string> {
    const reply = (await this.call(`/api/print?${query}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: rows.slice().buffer,
    })) as { id: string };
    return reply.id;
  }

  /** Cancels the waiting or running job: a waiting one is discarded, a running one stops after the copy in flight. */
  async cancel(): Promise<void> {
    await this.call('/api/print/cancel', { method: 'POST' });
  }

  /** Saves the hostname; the device announces `<hostname>.local` from then on. */
  async setHostname(hostname: string): Promise<void> {
    await this.call('/api/device/hostname', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostname }),
    });
  }

  /** Saves the NTP server ("" for automatic); the device restarts SNTP with it. */
  async setNtpServer(ntpServer: string): Promise<void> {
    await this.call('/api/device/ntp-server', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ntpServer }),
    });
  }

  /** The device clears its Wi-Fi credentials and reboots into Setup mode. */
  async forgetWifi(): Promise<void> {
    await this.call('/api/device/forget-wifi', { method: 'POST' });
  }

  /** The Calibration offset of every calibrated Media, by slug; a Media missing is at 0/0. */
  async calibration(): Promise<Record<string, CalibrationOffset>> {
    return (await this.call('/api/calibration', { method: 'GET', signal: AbortSignal.timeout(this.statusTimeoutMs) })) as Record<
      string,
      CalibrationOffset
    >;
  }

  /** Stores one Media's Calibration offset in whole dots; 0/0 resets it. */
  async setCalibration(media: string, offset: CalibrationOffset): Promise<void> {
    await this.call(`/api/calibration/${media}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ across: offset.across, along: offset.along }),
    });
  }

  /** Reset reason, uptime, boot and the Job history. */
  async diagnostics(): Promise<Diagnostics> {
    return (await this.call('/api/diagnostics', { method: 'GET', signal: AbortSignal.timeout(this.statusTimeoutMs) })) as Diagnostics;
  }

  /** The Device log lines after `after`. */
  async logs(after: number): Promise<LogPage> {
    return (await this.call(`/api/logs?after=${after}`, { method: 'GET', signal: AbortSignal.timeout(this.statusTimeoutMs) })) as LogPage;
  }

  /** Debug level in the Device log until turned off or the device restarts. */
  async setVerbose(verbose: boolean): Promise<void> {
    await this.call('/api/diagnostics/verbose', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verbose }),
    });
  }

  /** Check now: the device asks GitHub for the latest release. */
  async checkUpdate(): Promise<Status['update']> {
    return (await this.call('/api/ota/check', { method: 'POST' })) as Status['update'];
  }

  /** The device pulls the latest release itself; progress shows in the status poll's `ota`. */
  async installUpdate(): Promise<void> {
    await this.call('/api/ota/install', { method: 'POST' });
  }

  /** Clears `lastUpdate` once its outcome was shown. */
  async ackUpdate(): Promise<void> {
    await this.call('/api/ota/ack', { method: 'POST' });
  }

  /** Sends a firmware file; once it is taken the device restarts into it. */
  async uploadFirmware(bytes: Uint8Array<ArrayBuffer>, onProgress: (sent: number, total: number) => void): Promise<void> {
    const response = await this.upload(bytes, onProgress);
    if (!response.ok) {
      throw await this.errorOf(response);
    }
  }

  /** One copy's DYMO bytes of the last job, named as the device names it. */
  async lastJob(): Promise<Download> {
    const response = await this.fetch('/api/print/last.bin', { method: 'GET' });
    if (!response.ok) {
      throw await this.errorOf(response);
    }
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'last-job.bin';
    return { fileName, bytes: await response.blob() };
  }

  private async call(path: string, init: RequestInit): Promise<unknown> {
    const response = await this.fetch(path, init);
    if (!response.ok) {
      throw await this.errorOf(response);
    }
    try {
      return await response.json();
    } catch {
      // An empty or non-JSON reply.
      return null;
    }
  }

  /** An error reply as its code; one without a readable code is `unknown-error`. */
  private async errorOf(response: Response): Promise<ApiError> {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // An empty or non-JSON reply: only the status code tells.
    }
    const code = (body as { error?: unknown } | null)?.error;
    return new ApiError(typeof code === 'string' ? code : 'unknown-error');
  }
}
