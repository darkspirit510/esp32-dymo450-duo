import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { ApiError } from '../api/ApiError.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { Status } from '../api/Status.ts';
import type { PollResult } from '../workbench/PollResult.ts';
import type { UpdatePhase } from './UpdatePhase.ts';

/** How long "Restarting…" shows while polls fail after an update, before the normal offline handling. */
export const RESTART_WAIT_MS = 90_000;

/**
 * Updates as this page sees them: its own upload's progress, the device's running update from the status poll,
 * the restart that follows, and the last update's outcome until acknowledged. The overlay and the Updates section
 * read it; nothing here touches the DOM.
 */
export class UpdateState {
  /** This page's upload while it is sent, in bytes. */
  private readonly upload = signal<{ sent: number; total: number } | null>(null);
  /** An update ran and the device stopped answering: it restarts. */
  private readonly restarting = signal(false);
  /** The outcome this page acknowledged, so it hides before the next poll confirms. */
  private readonly acknowledged = signal<string | null>(null);
  /** An update was started or seen running, so failed polls mean the restart. */
  private watching = false;
  private restartTimer: ReturnType<typeof setTimeout> | undefined;

  /** What the overlay shows, or `null` with no update under way. */
  readonly phase: ReadonlySignal<UpdatePhase | null>;
  /** How the last update ended, until acknowledged; hidden while an update is under way. */
  readonly outcome: ReadonlySignal<NonNullable<Status['lastUpdate']> | null>;

  constructor(
    private readonly api: DeviceApi,
    private readonly poll: ReadonlySignal<PollResult>,
    private readonly restartWaitMs = RESTART_WAIT_MS,
  ) {
    this.phase = computed<UpdatePhase | null>(() => {
      const upload = this.upload.value;
      if (upload !== null) {
        return { kind: 'uploading', done: upload.sent, total: upload.total };
      }
      if (this.restarting.value) {
        return { kind: 'restarting' };
      }
      const poll = this.poll.value;
      if (poll.kind !== 'ok') {
        return null;
      }
      const ota = poll.status.ota;
      if (ota.state === 'downloading' || ota.state === 'verifying') {
        return { kind: ota.state, done: ota.done, total: ota.total };
      }
      return ota.state === 'restarting' ? { kind: 'restarting' } : null;
    });
    this.outcome = computed(() => {
      const poll = this.poll.value;
      const last = poll.kind === 'ok' ? poll.status.lastUpdate : null;
      if (last === null || this.phase.value !== null || this.acknowledged.value === outcomeKey(last)) {
        return null;
      }
      return last;
    });
  }

  /** Follows the status poll until the returned function is called. */
  start(): () => void {
    const stop = effect(() => this.follow(this.poll.value));
    return () => {
      stop();
      clearTimeout(this.restartTimer);
    };
  }

  /** Sends a firmware file; resolves to the API code it was refused with, or `null` once the device took it. */
  async uploadFirmware(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
    this.upload.value = { sent: 0, total: bytes.length };
    try {
      await this.api.uploadFirmware(bytes, (sent, total) => {
        this.upload.value = { sent, total };
      });
    } catch (error) {
      return codeOf(error);
    } finally {
      this.upload.value = null;
    }
    // The device restarts once the reply is out.
    this.watching = true;
    this.beginRestart();
    return null;
  }

  /** The device pulls the latest release; resolves to the API code it was refused with, or `null`. */
  async install(): Promise<string | null> {
    try {
      await this.api.installUpdate();
    } catch (error) {
      return codeOf(error);
    }
    this.watching = true;
    return null;
  }

  /** Check now; resolves to the API code it failed with, or `null`. The status poll carries the result. */
  async check(): Promise<string | null> {
    try {
      await this.api.checkUpdate();
      return null;
    } catch (error) {
      return codeOf(error);
    }
  }

  /** Hides the outcome at once and tells the device it was shown. */
  async acknowledge(): Promise<void> {
    const outcome = this.outcome.value;
    if (outcome === null) {
      return;
    }
    this.acknowledged.value = outcomeKey(outcome);
    try {
      await this.api.ackUpdate();
    } catch {
      // Offline: this page still hides it; another page or the next load shows it again.
    }
  }

  private follow(poll: PollResult): void {
    if (poll.kind === 'ok') {
      if (poll.status.ota.state !== 'idle') {
        this.watching = true;
      } else if (this.restarting.peek() || this.watching) {
        // Back after the restart, or the update failed before it.
        this.endRestart();
      }
      return;
    }
    if (poll.kind === 'offline' && this.watching && !this.restarting.peek() && this.upload.peek() === null) {
      this.beginRestart();
    }
  }

  private beginRestart(): void {
    this.restarting.value = true;
    clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => this.endRestart(), this.restartWaitMs);
  }

  private endRestart(): void {
    clearTimeout(this.restartTimer);
    this.watching = false;
    this.restarting.value = false;
  }
}

function outcomeKey(outcome: NonNullable<Status['lastUpdate']>): string {
  return `${outcome.result} ${outcome.version}`;
}

function codeOf(error: unknown): string {
  return error instanceof ApiError ? error.code : 'unknown-error';
}
