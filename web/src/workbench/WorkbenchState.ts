import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { ApiError } from '../api/ApiError.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { PrinterKind } from '../api/Job.ts';
import type { Design } from '../design/Design.ts';
import type { Layout } from '../design/Layout.ts';
import { FitModel } from '../design/FitModel.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { MEDIA, TAPE_TYPES } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';
import type { BrowserSettings } from '../persistence/BrowserSettings.ts';
import { printQuery } from '../print/printQuery.ts';
import { rasterize } from '../raster/rasterize.ts';
import { render } from '../render/render.ts';
import type { PollResult } from './PollResult.ts';

export const MIN_COPIES = 1;
export const MAX_COPIES = 99;

/**
 * What the Workbench shows and edits: the Design (saved as the Draft on every edit), the selected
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
  readonly updateAvailable = computed(() => {
    const poll = this.poll.value;
    return poll.kind === 'ok' && poll.status.update.available;
  });

  private readonly fitModel: FitModel;
  /** Bumped when a job is accepted, so a poll answered from before then can't show the printer free. */
  private pollGeneration = 0;
  /** The last poll stored, without the fields that change on every poll. */
  private lastPoll = '';

  constructor(
    private readonly api: DeviceApi,
    private readonly settings: BrowserSettings,
    private readonly measure: TextMeasure,
  ) {
    this.fitModel = new FitModel(measure);
    this.design = signal<Design>(settings.draft());
    this.layout = computed(() => this.fitModel.layout(this.design.value, this.media.value));
  }

  /** Changes the Design as a whole block and saves the Draft. */
  edit(changes: Partial<Design>): void {
    this.design.value = { ...this.design.value, ...changes };
    this.settings.saveDraft(this.design.value);
    this.printError.value = null;
  }

  /** Switching keeps the text and all formatting; Fit re-fits to the new band. */
  selectMedia(media: Media): void {
    this.media.value = media;
    this.printError.value = null;
  }

  selectTapeType(tapeType: TapeType): void {
    this.tapeType.value = tapeType;
    this.printError.value = null;
  }

  setCopies(copies: number): void {
    if (Number.isFinite(copies)) {
      this.copies.value = Math.min(MAX_COPIES, Math.max(MIN_COPIES, Math.round(copies)));
    }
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

  /** Stores a poll result, skipping one that only moved the clock, so a quiet poll re-renders nothing. */
  private setPoll(result: PollResult): void {
    const key = JSON.stringify(result.kind === 'ok' ? { ...result.status, uptimeMs: 0, time: 0 } : result);
    if (key !== this.lastPoll) {
      this.lastPoll = key;
      this.poll.value = result;
    }
  }

  /** Renders the Design at the printer's resolution and sends the packed rows to `POST /api/print`. */
  async print(): Promise<void> {
    if (this.blocker.value !== null || this.sending.value) {
      return;
    }
    const media = this.media.value;
    this.sending.value = true;
    this.printError.value = null;
    try {
      const raster = rasterize(render(this.design.value, media, this.measure).image);
      const query = printQuery({ media, raster, copies: this.copies.value, tapeType: this.tapeType.value });
      await this.api.print(query, raster.packRows());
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
}

