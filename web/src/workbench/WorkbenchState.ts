import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { ApiError } from '../api/ApiError.ts';
import { renderTestPattern } from '../calibration/testPattern.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { Job, PrinterKind } from '../api/Job.ts';
import type { Design } from '../design/Design.ts';
import type { DesignImage } from '../design/DesignImage.ts';
import type { Layout } from '../design/Layout.ts';
import { FitModel } from '../design/FitModel.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import type { DotMask } from '../image/DotMask.ts';
import { toDots } from '../image/toDots.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { MEDIA, TAPE_TYPES } from '../media/catalogue.ts';
import { bandMm } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';
import type { BrowserSettings } from '../persistence/BrowserSettings.ts';
import { printQuery } from '../print/printQuery.ts';
import type { RgbaImage } from '../raster/rasterize.ts';
import { rasterize } from '../raster/rasterize.ts';
import { render } from '../render/render.ts';
import { lastPrintedSelection } from './lastPrintedSelection.ts';
import type { PollResult } from './PollResult.ts';
import type { PrintOutcome } from './PrintOutcome.ts';
import type { PrintSnapshot } from './PrintSnapshot.ts';

export const MIN_COPIES = 1;
export const MAX_COPIES = 99;

/**
 * What the Workbench shows and edits: the Design (saved as the Draft on every edit, without its Image), the selected
 * Media and Tape type, copies, the latest status poll and Print. Components read the signals and call
 * the methods; nothing here touches the DOM, apart from the renderer's offscreen canvas on Print.
 */
export class WorkbenchState {
  readonly design: Signal<Design>;
  readonly media = signal<Media>(MEDIA[0]);
  readonly tapeType = signal<TapeType>(TAPE_TYPES[0]);
  readonly copies = signal(MIN_COPIES);
  readonly poll = signal<PollResult>({ kind: 'pending' });
  /** True while the print upload is on its way. */
  readonly sending = signal(false);
  /** The last file picked for the Image could not be read, until the next Image or edit. */
  readonly imageUnreadable = signal(false);
  /** The API code of the last Print that was refused, until the next edit. */
  readonly printError = signal<string | null>(null);

  readonly printer = computed<PrinterKind>(() => (this.media.value.kind === 'tape' ? 'tape' : 'label'));
  readonly layout: ReadonlySignal<Layout>;
  /**
   * What keeps the device from printing, in blocker order, or `null` when it is ready for a job.
   * The printer status and the summary line both read it.
   */
  readonly connection = computed<'printer.checking' | 'printer.offline' | 'printer.disconnected' | 'printer.busy' | null>(() => {
    const poll = this.poll.value;
    if (poll.kind === 'pending') {
      return 'printer.checking';
    }
    if (poll.kind === 'offline') {
      return 'printer.offline';
    }
    if (!poll.status.connected) {
      return 'printer.disconnected';
    }
    if (poll.status.busy) {
      return 'printer.busy';
    }
    return null;
  });
  /** Why Print is greyed out, or `null` when it may print. Fit warnings never block. */
  readonly blocker = computed<MessageKey | null>(() => this.connection.value ?? (this.layout.value.empty ? 'footer.empty' : null));
  /** The running or most recent job of this boot, from any device. */
  readonly job = computed<Job | null>(() => {
    const poll = this.poll.value;
    return poll.kind === 'ok' ? poll.status.job : null;
  });
  /** Cancel was pressed for the job that still waits or runs: its copy in flight is finishing. */
  readonly cancelling = computed(() => {
    const job = this.job.value;
    return job !== null && job.id === this.cancelRequested.value && (job.state === 'sending' || job.state === 'waiting-for-media');
  });
  /** A tape job waits for a cassette: every open device shows it, with Cancel. */
  readonly waitingForMedia = computed(() => this.job.value?.state === 'waiting-for-media');
  /** How this device's last job ended, until dismissed. Only the device that sent a job sees this. */
  readonly outcome = signal<PrintOutcome | null>(null);
  /**
   * This device's job while it waits or runs: copies sent so far of all copies. Before a poll
   * reports the job it counts from 0.
   */
  readonly progress = computed<{ copiesSent: number; copies: number } | null>(() => {
    const own = this.ownJob.value;
    if (own === null) {
      return null;
    }
    const job = this.job.value;
    return job?.id === own.id ? { copiesSent: job.copiesSent, copies: job.copies } : { copiesSent: 0, copies: own.copies };
  });
  /** Copies and Print stay greyed out from pressing Print until ✓ Printed is gone. */
  readonly locked = computed(() => this.sending.value || this.progress.value !== null || this.outcome.value?.kind === 'printed');
  readonly updateAvailable = computed(() => {
    const poll = this.poll.value;
    return poll.kind === 'ok' && poll.status.update.available;
  });

  private readonly fitModel: FitModel;
  /** Bumped when a job is accepted, so a poll answered from before then can't show the printer free. */
  private pollGeneration = 0;
  /** The last poll stored, without the fields that change on every poll. */
  private lastPoll = '';
  /** Set once the user picks a Media or Tape type or prints; Last printed Media then never overrides it. */
  private picked = false;
  /** The job this device sent, from its acceptance until a poll shows how it ended. */
  private readonly ownJob = signal<{ id: string; copies: number } | null>(null);
  /** The job Cancel was pressed for, so the button answers at once while the copy in flight finishes. */
  private readonly cancelRequested = signal<string | null>(null);
  /** What the last job sent, kept for Retry while its failure banner shows. */
  private snapshot: PrintSnapshot | null = null;
  private printedTimer: ReturnType<typeof setTimeout> | undefined;
  /** The last Image drawn as dots, kept while picture, size and Photo stay the same. */
  private dotsCache: { readonly key: readonly unknown[]; readonly mask: DotMask } | null = null;

  constructor(
    private readonly api: DeviceApi,
    private readonly settings: BrowserSettings,
    private readonly measure: TextMeasure,
    /** How long ✓ Printed shows before copies reset to 1. */
    private readonly printedMs = 1500,
  ) {
    this.fitModel = new FitModel(measure);
    this.design = signal<Design>(settings.draft());
    this.layout = computed(() => this.fitModel.layout(this.design.value, this.media.value));
  }

  /** Changes the Design as a whole block and saves the Draft. */
  edit(changes: Partial<Design>): void {
    this.design.value = { ...this.design.value, ...changes };
    this.settings.saveDraft(this.design.value);
    this.imageUnreadable.value = false;
    this.printError.value = null;
    this.dropBanner();
  }

  /**
   * Puts a decoded picture in as the Image. A new Image starts at the start of the Media, as tall as the
   * band and cut sharp; a replaced one keeps its side, size and Photo.
   */
  addImage(source: RgbaImage): void {
    const current = this.design.value.image;
    this.edit({
      image: current === null ? { source, side: 'left', heightMm: bandMm(this.media.value), photo: false } : { ...current, source },
    });
  }

  editImage(changes: Partial<Omit<DesignImage, 'source'>>): void {
    const current = this.design.value.image;
    if (current !== null) {
      this.edit({ image: { ...current, ...changes } });
    }
  }

  removeImage(): void {
    this.edit({ image: null });
  }

  /**
   * The Image as printer dots at its drawn size, for the preview, or `null` without one. Drawn again only
   * when the picture, its size in dots or Photo change, so typing never redraws it.
   */
  imageDots(): DotMask | null {
    const image = this.design.value.image;
    const placed = this.layout.value.image;
    if (image === null || placed === null) {
      return null;
    }
    const key = [image.source, placed.widthDots, placed.heightDots, image.photo];
    if (this.dotsCache === null || this.dotsCache.key.some((part, i) => part !== key[i])) {
      this.dotsCache = { key, mask: toDots(image.source, placed.widthDots, placed.heightDots, image.photo) };
    }
    return this.dotsCache.mask;
  }

  /** A picked file was no image the browser could read: the Image stays as it was. */
  rejectImage(): void {
    this.imageUnreadable.value = true;
  }

  /** Switching keeps the text and all formatting; Fit re-fits to the new band. */
  selectMedia(media: Media): void {
    this.picked = true;
    if (media.id !== this.media.value.id) {
      this.dropBanner();
    }
    this.media.value = media;
    this.printError.value = null;
    // The Image shrinks to a narrower band, and stays that size when switching back.
    const image = this.design.value.image;
    if (image !== null && image.heightMm > bandMm(media)) {
      this.design.value = { ...this.design.value, image: { ...image, heightMm: bandMm(media) } };
    }
  }

  selectTapeType(tapeType: TapeType): void {
    this.picked = true;
    if (tapeType.id !== this.tapeType.value.id) {
      this.dropBanner();
    }
    this.tapeType.value = tapeType;
    this.printError.value = null;
  }

  setCopies(copies: number): void {
    if (Number.isFinite(copies)) {
      this.copies.value = Math.min(MAX_COPIES, Math.max(MIN_COPIES, Math.round(copies)));
    }
  }

  /**
   * Opens on Last printed Media, read once from `GET /api/device`. Without an answer, or once the user
   * picked a Media of their own, it changes nothing.
   */
  async openOnLastPrintedMedia(): Promise<void> {
    let lastMedia;
    try {
      lastMedia = (await this.api.device()).lastMedia;
    } catch {
      return;
    }
    if (this.picked) {
      return;
    }
    const selection = lastPrintedSelection(lastMedia ?? {});
    this.media.value = selection.media;
    this.tapeType.value = selection.tapeType;
  }

  /** Polls the status of the printer the selected Media needs, about every `intervalMs`. Returns a stop function. */
  startPolling(intervalMs: number): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const generation = this.pollGeneration;
      let result: PollResult;
      try {
        result = { kind: 'ok', status: await this.api.status(this.printer.value, Date.now()) };
      } catch {
        result = { kind: 'offline' };
      }
      if (!stopped && generation === this.pollGeneration) {
        this.setPoll(result);
        this.followJob(result);
      }
      if (!stopped) {
        timer = setTimeout(() => void tick(), intervalMs);
      }
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }

  /** Stops the ✓ Printed timer, for when the Workbench goes away. Polling has its own stop function. */
  dispose(): void {
    clearTimeout(this.printedTimer);
  }

  /** Stores a poll result, skipping one that only moved the clock, so a quiet poll re-renders nothing. */
  private setPoll(result: PollResult): void {
    const key = JSON.stringify(result.kind === 'ok' ? { ...result.status, uptimeMs: 0, time: 0 } : result);
    if (key !== this.lastPoll) {
      this.lastPoll = key;
      this.poll.value = result;
    }
  }

  /** Cancels the waiting or running job, whichever device started it. */
  async cancel(): Promise<void> {
    this.cancelRequested.value = this.job.value?.id ?? this.ownJob.value?.id ?? null;
    try {
      await this.api.cancel();
    } catch {
      // Offline: the next poll still shows the job, and Cancel stays on offer.
      this.cancelRequested.value = null;
    }
  }

  /** Renders the Design at the printer's resolution and sends the packed rows to `POST /api/print`. */
  async print(): Promise<void> {
    if (this.blocker.value !== null || this.sending.value) {
      return;
    }
    // Printing settles the Media: a late Last printed Media must not switch it under the job.
    this.picked = true;
    const media = this.media.value;
    const tapeType = this.tapeType.value;
    let snapshot: PrintSnapshot;
    try {
      const raster = rasterize(render(this.design.value, media, this.measure).image);
      snapshot = {
        media,
        tapeType,
        raster: { bytesPerRow: raster.bytesPerRow, rows: raster.rows },
        rows: raster.packRows(),
        copies: this.copies.value,
      };
    } catch {
      this.printError.value = 'unknown-error';
      return;
    }
    await this.send(snapshot);
  }

  /**
   * Prints a Media's Test pattern as an ordinary one-copy job, with the selected Tape type on tape. The Design
   * and the selected Media stay as they are. Resolves to why it was refused (an API code or a printer blocker
   * key), or `null` once the job was accepted.
   */
  async printTestPattern(media: Media): Promise<string | null> {
    if (this.connection.value !== null) {
      return this.connection.value;
    }
    if (this.sending.value) {
      return 'busy';
    }
    let snapshot: PrintSnapshot;
    try {
      const raster = rasterize(renderTestPattern(media).image);
      snapshot = {
        media,
        tapeType: this.tapeType.value,
        raster: { bytesPerRow: raster.bytesPerRow, rows: raster.rows },
        rows: raster.packRows(),
        copies: 1,
      };
    } catch {
      return 'unknown-error';
    }
    await this.send(snapshot);
    return this.printError.value;
  }

  /** Sends a snapshot as a new job; once accepted, this device follows it until a poll shows how it ended. */
  private async send(snapshot: PrintSnapshot): Promise<void> {
    this.sending.value = true;
    this.printError.value = null;
    try {
      const id = await this.api.print(printQuery(snapshot), snapshot.rows);
      this.ownJob.value = { id, copies: snapshot.copies };
      this.snapshot = snapshot;
      clearTimeout(this.printedTimer);
      this.outcome.value = null;
      // The job runs now: show the printer busy until a poll sent after this says otherwise.
      this.pollGeneration += 1;
      const poll = this.poll.value;
      if (poll.kind === 'ok') {
        this.setPoll({ kind: 'ok', status: { ...poll.status, busy: true } });
      }
    } catch (error) {
      // No reply at all (the upload broke off): a generic failure.
      this.printError.value = error instanceof ApiError ? error.code : 'unknown-error';
    } finally {
      this.sending.value = false;
    }
  }

  /** Follows this device's job in a poll sent after it was accepted, until the job ends. */
  private followJob(result: PollResult): void {
    const own = this.ownJob.value;
    if (own === null || result.kind !== 'ok') {
      return;
    }
    const job = result.status.job;
    if (job?.id === own.id && (job.state === 'sending' || job.state === 'waiting-for-media')) {
      return;
    }
    // Ended, or gone (the device restarted and lost it).
    this.ownJob.value = null;
    if (job?.id !== own.id) {
      this.snapshot = null;
    } else if (job.state === 'done') {
      this.snapshot = null;
      this.outcome.value = { kind: 'printed' };
      this.printedTimer = setTimeout(() => {
        if (this.outcome.value?.kind === 'printed') {
          this.outcome.value = null;
          this.copies.value = MIN_COPIES;
        }
      }, this.printedMs);
    } else if (job.state === 'cancelled') {
      this.snapshot = null;
      this.outcome.value = { kind: 'cancelled', copiesSent: job.copiesSent, copies: job.copies };
    } else if (job.state === 'failed') {
      // The snapshot stays for Retry.
      this.outcome.value = { kind: 'failed', code: job.error ?? 'unknown-error', copiesSent: job.copiesSent, copies: job.copies };
    }
  }

  /** Re-sends the snapshot of the failed job for the copies it did not print. */
  async retry(): Promise<void> {
    const outcome = this.outcome.value;
    const snapshot = this.snapshot;
    if (outcome?.kind !== 'failed' || snapshot === null || this.connection.value !== null || this.sending.value) {
      return;
    }
    if (outcome.copiesSent >= outcome.copies) {
      return;
    }
    await this.send({ ...snapshot, copies: outcome.copies - outcome.copiesSent });
  }

  /** An edit, a Media or a Tape type change: Retry would no longer print what is on screen. */
  private dropBanner(): void {
    if (this.outcome.value?.kind !== 'printed') {
      this.dismiss();
    }
  }

  /** Closes the Cancelled or failure banner and drops the snapshot Retry would send. */
  dismiss(): void {
    this.outcome.value = null;
    this.snapshot = null;
  }
}

