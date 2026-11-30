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
  /** The device's Version when the update was started or first seen, to tell a new firmware from a rollback. */
  private versionBefore: string | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | undefined;

  /** What the overlay shows, or `null` with no update under way. */
  readonly phase: ReadonlySignal<UpdatePhase | null>;
  /** How the last update ended, until acknowledged; hidden while an update is under way. */
  readonly outcome: ReadonlySignal<NonNullable<Status['lastUpdate']> | null>;

  constructor(
    private readonly api: DeviceApi,
    private readonly poll: ReadonlySignal<PollResult>,
    private readonly restartWaitMs = RESTART_WAIT_MS,
    /**
     * The device came back running another Version: this page is still the old firmware's web app, so it reloads
     * the new one (the outcome is still reported there, until acknowledged).
     */
    private readonly onNewFirmware: () => void = () => window.location.reload(),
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
    this.startWatching();
    this.upload.value = { sent: 0, total: bytes.length };
    try {
      await this.api.uploadFirmware(bytes, (sent, total) => {
        this.upload.value = { sent, total };
      });
    } catch (error) {
      this.watching = false;
      return codeOf(error);
    } finally {
      this.upload.value = null;
    }
    // The device restarts once the reply is out.
    this.beginRestart();
    return null;
  }

  /** The device pulls the latest release; resolves to the API code it was refused with, or `null`. */
  async install(): Promise<string | null> {
    this.startWatching();
    try {
      await this.api.installUpdate();
    } catch (error) {
      this.watching = false;
      return codeOf(error);
    }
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

  /** Notes the running Version before an update, and lets its outcome show even if an equal one was acknowledged. */
  private startWatching(): void {
    const poll = this.poll.peek();
    this.versionBefore = poll.kind === 'ok' ? poll.status.version : null;
    this.acknowledged.value = null;
    this.watching = true;
  }

  private follow(poll: PollResult): void {
    if (poll.kind === 'ok') {
      if (poll.status.lastUpdate === null) {
        this.acknowledged.value = null;
      }
      if (poll.status.ota.state !== 'idle') {
        if (!this.watching) {
          // Started from another page.
          this.versionBefore = poll.status.version;
        }
        this.watching = true;
      } else if (this.restarting.peek() || this.watching) {
        // Back after the restart, or the update failed before it.
        const renewed = this.versionBefore !== null && poll.status.version !== this.versionBefore;
        this.endRestart();
        if (renewed) {
          this.onNewFirmware();
        }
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
    this.versionBefore = null;
    this.restarting.value = false;
  }
}

function outcomeKey(outcome: NonNullable<Status['lastUpdate']>): string {
  return `${outcome.result} ${outcome.version}`;
}

function codeOf(error: unknown): string {
  return error instanceof ApiError ? error.code : 'unknown-error';
}
