import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { ApiError } from '../api/ApiError.ts';
import { renderTestPattern } from '../calibration/testPattern.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { Job, PrinterKind } from '../api/Job.ts';
import type { Box } from '../design/Box.ts';
import type { Design, TapeLength } from '../design/Design.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import { drawnBoxes } from '../design/drawnBoxes.ts';
import { LINE_THICKNESS_MM, type LineElement } from '../design/LineElement.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import { duplicateBox, newImage, newLine, newQr, newText, type PlacementContext } from '../design/newElements.ts';
import { Picture } from '../design/Picture.ts';
import { moveBox } from './dragBox.ts';
import { History } from './History.ts';
import type { Layout } from '../design/Layout.ts';
import type { LayoutWarning } from '../design/LayoutWarning.ts';
import { FitModel } from '../design/FitModel.ts';
import { freeElementId } from '../design/freeElementId.ts';
import { hasContent } from '../design/hasContent.ts';
import { followMedia, freshDesign, isSingleText, NEW_TEXT_FORMAT, textTemplateText, type TextFormat } from '../design/newDesign.ts';
import type { TextElement } from '../design/TextElement.ts';
import type { TextLayout } from '../design/TextLayout.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import type { LanguageCode } from '../i18n/languages.ts';
import { fieldText, templateDesign, templateField } from '../templates/catalogue.ts';
import type { Template } from '../templates/Template.ts';
import { singleLineText } from '../templates/singleLineText.ts';
import { MEDIA, TAPE_TYPES } from '../media/catalogue.ts';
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
/** An arrow key moves the selected Element this far, Shift + arrow the larger step, in mm. */
const NUDGE_MM = 0.5;
const NUDGE_BIG_MM = 5;
/** How long a toast shows. */
const TOAST_MS = 3000;
/** Box sizes closer than this are the same, in mm. */
const SAME_MM = 1e-6;

/**
 * What the Workbench shows and edits: the Design (saved as the Draft on every edit, without the Images' pictures,
 * which are kept for the session only), the selected Media and Tape type, copies, the latest status poll and Print. Components read the signals and call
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
  /** The last picture picked or dropped could not be read, until the next edit. */
  readonly imageUnreadable = signal(false);
  /** The API code of the last Print that was refused, until the next edit. */
  readonly printError = signal<string | null>(null);

  /** A picked Media waiting for the Switch-Media confirm, with the Media the Design was made for; or `null`. */
  readonly mediaSwitch = signal<{ readonly media: Media; readonly current: Media } | null>(null);

  /** The id of the selected Element, or `null`. One Element is selected at a time. */
  readonly selected = signal<string | null>(null);
  /** Each step keeps the Media too, so applying a Template of another Media is undone in one step. */
  private readonly history = new History<{ readonly design: Design; readonly media: Media }>();
  /** The UI language: untouched prefills are drawn and printed in it. */
  readonly language = signal<LanguageCode>('en');
  /** A picked Template waiting for the Apply confirm, with the Media it goes on and the Design's Media; or `null`. */
  readonly templateApply = signal<{ readonly template: Template; readonly media: Media; readonly current: Media } | null>(null);
  /**
   * On opening, a Draft made for another Media than Last printed Media: the reload dialog asks whether to continue
   * it on its own Media or start new on the other. `null` otherwise.
   */
  readonly reloadChoice = signal<{ readonly draft: Media; readonly current: Media } | null>(null);
  /** The Template the Design was seeded from: its first Field's, or `null` with no Field. */
  readonly templateInUse = computed<string | null>(() => this.design.value.elements.find((element) => element.field !== undefined)?.field?.template ?? null);
  /** Session-only Undo and Redo of the Design. */
  readonly canUndo = this.history.canUndo;
  readonly canRedo = this.history.canRedo;
  /** The selected Element, or `null`. */
  readonly selectedElement = computed<DesignElement | null>(() => this.design.value.elements.find((element) => element.id === this.selected.value) ?? null);
  /** The Image the phone's Image sheet acts on: the selected Image, else the Design's only one, else `null`. */
  readonly sheetImage = computed<ImageElement | null>(() => {
    const selected = this.selectedElement.value;
    if (selected?.kind === 'image') {
      return selected;
    }
    const images = this.design.value.elements.filter((element) => element.kind === 'image');
    return images.length === 1 ? images[0]! : null;
  });
  /** Each laid-out Element's drawn box by id. */
  readonly drawnBoxes = computed(() => drawnBoxes(this.layout.value));
  /** A short message over the canvas, e.g. why a Locked Element didn't move; it goes by itself. */
  readonly toast = signal<MessageKey | null>(null);
  /** Counts the requests to start typing in the selected Text; the canvas then puts the caret in its box. */
  readonly typingRequest = signal(0);
  /** Counts the requests to put the caret in the selected QR code's Data field: Enter, a tap or a double-click on it. */
  readonly qrDataRequest = signal(0);
  /** QR codes are for paper labels only. */
  readonly canAddQr = computed(() => this.media.value.kind === 'paper');
  /** The latest request to choose a picture for an Image, a new value each time; the canvas then opens the file picker. */
  readonly pictureRequest = signal<{ readonly id: string } | null>(null);

  readonly printer = computed<PrinterKind>(() => (this.media.value.kind === 'tape' ? 'tape' : 'label'));
  readonly layout: ReadonlySignal<Layout>;
  /**
   * The Text the toolbar and the canvas edit: the selected Text, else the Design's first Text. A Design without
   * one gets the *Text* Template's Text on the first edit.
   */
  readonly text = computed<TextElement>(() => {
    const elements = this.design.value.elements;
    const texts = elements.filter((element) => element.kind === 'text');
    return (
      texts.find((text) => text.id === this.selected.value) ??
      texts[0] ??
      textTemplateText(freeElementId(new Set(elements.map((element) => element.id))), NEW_TEXT_FORMAT, this.media.value)
    );
  });
  /** How the edited Text is laid out. */
  readonly textLayout = computed<TextLayout>(() => {
    const id = this.text.value.id;
    return (
      this.layout.value.texts.find((text) => text.id === id) ??
      this.fitModel.layout({ ...this.design.value, elements: [this.text.value] }, this.media.value, this.language.value).texts[0]!
    );
  });
  /** What the edited Text shows and prints: its text, or its untouched prefill in the UI language. */
  readonly shownText = computed(() => fieldText(this.text.value, this.language.value));
  /** The edited Text is a single-line Field: Enter and Tab go to the next Field, line breaks become spaces. */
  readonly singleLine = computed(() => {
    const field = this.text.value.field;
    return field !== undefined && templateField(field)?.singleLine === true;
  });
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
  readonly blocker = computed<MessageKey | null>(() => {
    const layout = this.layout.value;
    if (this.connection.value !== null) {
      return this.connection.value;
    }
    if (layout.empty) {
      return 'footer.empty';
    }
    return layout.tooSmallQr.length > 0 ? 'footer.qrTooSmall' : null;
  });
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
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** The Media the Design is made for, saved with it in the Draft. */
  private designMedia: Media;

  constructor(
    private readonly api: DeviceApi,
    private readonly settings: BrowserSettings,
    private readonly measure: TextMeasure,
    /** How long ✓ Printed shows before copies reset to 1. */
    private readonly printedMs = 1500,
  ) {
    this.fitModel = new FitModel(measure);
    const draft = settings.draft(this.media.value);
    this.design = signal<Design>(draft.design);
    this.designMedia = MEDIA.find((media) => media.id === draft.mediaId) ?? this.media.value;
    // A single Text follows the Media; any other Draft opens on its own until Last printed Media is known.
    if (!isSingleText(draft.design)) {
      this.media.value = this.designMedia;
    }
    this.followMedia(this.media.value);
    this.layout = computed(() => this.fitModel.layout(this.design.value, this.media.value, this.language.value));
  }

  setLanguage(language: LanguageCode): void {
    this.language.value = language;
  }

  /**
   * Picking a Template in the flyout of `media`: it applies on its own Media (*Text* on `media`), switching to it,
   * behind the Apply confirm when the Design has content: the Template then waits in `templateApply`.
   */
  applyTemplate(template: Template, media: Media): void {
    // The user chose: a late Last printed Media must not switch under the confirm or open the reload dialog.
    this.picked = true;
    const target = template.media === null ? media : (MEDIA.find((candidate) => candidate.id === template.media) ?? media);
    if (hasContent(this.design.value)) {
      this.templateApply.value = { template, media: target, current: this.designMedia };
      return;
    }
    this.putTemplate(template, target);
  }

  /** Apply, in the Apply confirm. */
  confirmTemplateApply(): void {
    const pending = this.templateApply.value;
    if (pending !== null) {
      this.templateApply.value = null;
      this.putTemplate(pending.template, pending.media);
    }
  }

  /** Cancel, in the Apply confirm: the Media and the Design stay. */
  cancelTemplateApply(): void {
    this.templateApply.value = null;
  }

  /** Replaces every Element with the Template's Fields on `media`, switching to it: one Undo step. Pictures go. */
  private putTemplate(template: Template, media: Media): void {
    const design = templateDesign(template, media, this.design.value.tapeLength);
    this.picked = true;
    this.printError.value = null;
    if (media.id === this.designMedia.id && JSON.stringify(design) === JSON.stringify(this.design.value)) {
      this.media.value = media;
      return;
    }
    this.history.record(this.here(), null);
    this.media.value = media;
    this.designMedia = media;
    this.design.value = design;
    this.selected.value = null;
    this.saveDraft();
    this.edited();
  }

  /**
   * Enter or Tab in a single-line Field: selects the next Field in list order (`-1`: the previous one), around
   * from the last to the first, skipping Lines and Image slots, which take no typing; typing starts in a Text, and a
   * QR code's Data field takes the caret.
   */
  nextField(direction: 1 | -1): void {
    const fields = this.design.value.elements.filter((element) => element.field !== undefined && (element.kind === 'text' || element.kind === 'barcode'));
    if (fields.length === 0) {
      return;
    }
    const at = fields.findIndex((element) => element.id === this.selected.value);
    const index = at < 0 ? (direction > 0 ? 0 : fields.length - 1) : (at + direction + fields.length) % fields.length;
    const next = fields[index]!;
    this.select(next.id);
    if (next.kind === 'text') {
      this.typingRequest.value += 1;
    } else if (next.kind === 'barcode') {
      this.qrDataRequest.value += 1;
    }
  }

  /** Switch to {draft}, in the reload dialog: the Draft stays on its own Media, and Last printed Media is unchanged. */
  continueDraft(): void {
    if (this.reloadChoice.value !== null) {
      this.reloadChoice.value = null;
      this.picked = true;
    }
  }

  /** Start new, in the reload dialog: the *Text* Template on the other Media, with nothing to undo. */
  startNew(): void {
    const choice = this.reloadChoice.value;
    if (choice !== null) {
      this.reloadChoice.value = null;
      this.startFresh(choice.current);
    }
  }

  /** The *Text* Template on `media`, with nothing to undo. */
  private startFresh(media: Media): void {
    this.history.clear();
    this.selected.value = null;
    this.media.value = media;
    this.designMedia = media;
    this.design.value = freshDesign(media);
    this.saveDraft();
    this.edited();
  }

  /** The Design with the Media it is made for, as an Undo step keeps them. */
  private here(): { readonly design: Design; readonly media: Media } {
    return { design: this.design.value, media: this.designMedia };
  }

  /**
   * The Auto width toggle, for the edited Text. Turned on, its box hugs the text while the tape is on Auto length;
   * turned off, it keeps the width it is drawn at, and a frame-following Text gets that as a real box.
   */
  setAutoWidth(autoWidth: boolean): void {
    const text = this.text.value;
    const box = !autoWidth && text.box === null ? this.boxOf(text) : text.box;
    this.putText({ ...text, box, autoWidth });
  }

  /** Changes the edited Text's content or formatting and saves the Draft. Typing in one Text is one Undo step. */
  editText(changes: Partial<TextFormat>): void {
    const typing = Object.keys(changes).every((key) => key === 'text');
    // A single-line Field takes no line breaks: pasted ones become spaces.
    const text = typeof changes.text === 'string' && this.singleLine.value ? { text: singleLineText(changes.text) } : {};
    this.putText({ ...this.text.value, ...changes, ...text }, typing ? `type:${this.text.value.id}` : null);
  }

  /** Puts the edited Text back changed; a Design without one gets it added. */
  private putText(text: TextElement, run: string | null = null): void {
    const elements = this.design.value.elements;
    const index = elements.findIndex((element) => element.id === text.id);
    this.edit({ elements: index < 0 ? [...elements, text] : elements.map((element, i) => (i === index ? text : element)) }, run);
  }

  /** Selects the Element with this id; an id the Design doesn't hold selects nothing. A new selection ends an Undo run. */
  select(id: string | null): void {
    const selected = this.design.value.elements.some((element) => element.id === id) ? id : null;
    if (selected !== this.selected.value) {
      this.history.breakRun();
    }
    this.selected.value = selected;
  }

  /** A tap on the selected Text, a double-click or Enter: typing starts in its box. Locked Texts take typing too. */
  startTyping(): void {
    const kind = this.selectedElement.value?.kind;
    if (kind === 'text') {
      this.typingRequest.value += 1;
    } else if (kind === 'barcode') {
      this.qrDataRequest.value += 1;
    }
  }

  /**
   * A tap (or the second click of a double-click) on the selected Element: typing starts in a Text, a QR code's
   * Data field takes the caret, and an empty Image slot asks for a picture.
   */
  tapSelected(): void {
    const element = this.selectedElement.value;
    if (element?.kind === 'image' && element.picture === undefined) {
      this.pictureRequest.value = { id: element.id };
    } else {
      this.startTyping();
    }
  }

  /** Takes the last edit back. */
  undo(): void {
    this.restore(this.history.undo(this.here()));
  }

  /** Does the last edit Undo took back again. */
  redo(): void {
    this.restore(this.history.redo(this.here()));
  }

  private restore(step: { readonly design: Design; readonly media: Media } | null): void {
    if (step === null) {
      return;
    }
    this.media.value = step.media;
    this.designMedia = step.media;
    this.design.value = step.design;
    this.saveDraft();
    this.edited();
    if (this.selectedElement.value === null) {
      this.selected.value = null;
    }
  }

  /** Adds a Text with the New Design defaults on top, where new Elements go, and selects it. */
  addText(): void {
    this.addElement(newText(this.freeId(), this.placement()));
  }

  /** Adds an empty QR code on top, a 20 mm square centred on paper, and selects it. Tape offers none. */
  addQr(): void {
    if (this.canAddQr.value) {
      this.addElement(newQr(this.freeId(), this.placement()));
    }
  }

  /** The data of the QR code with this id; filling in, so a Locked one takes it too. Typing in one QR code is one Undo step. */
  setQrData(id: string, data: string): void {
    const code = this.barcodeById(id);
    if (code !== null) {
      this.replaceElement({ ...code, data }, `type:${id}`);
    }
  }

  /** L, M, Q or H for the QR code with this id; formatting, so a Locked one takes it too. */
  setQrErrorCorrection(id: string, errorCorrection: BarcodeElement['options']['errorCorrection']): void {
    const code = this.barcodeById(id);
    if (code !== null) {
      this.replaceElement({ ...code, options: { ...code.options, errorCorrection } });
    }
  }

  private barcodeById(id: string): BarcodeElement | null {
    const element = this.design.value.elements.find((candidate) => candidate.id === id);
    return element?.kind === 'barcode' ? element : null;
  }

  /** Adds a horizontal Line on top, where new Elements go, and selects it. */
  addLine(): void {
    this.addElement(newLine(this.freeId(), this.placement()));
  }

  /**
   * Gives an Element a new box, from a drag, a handle or a nudge. A Locked one stays and the toast says why. The
   * frame-following Text gets a real box; a Text made wider or narrower by hand loses auto width.
   */
  placeElement(id: string, box: Box, run: string | null = null): void {
    const element = this.design.value.elements.find((candidate) => candidate.id === id);
    if (element === undefined) {
      return;
    }
    if (element.locked) {
      this.refuseLocked();
      return;
    }
    const resizedAlong = Math.abs(box.w - this.boxOf(element).w) > SAME_MM;
    const placed: DesignElement = element.kind === 'text' && resizedAlong ? { ...element, box, autoWidth: false } : { ...element, box };
    this.replaceElement(placed, run);
  }

  /** Moves the selected Element by an arrow key: 0.5 mm, or 5 mm with Shift. */
  nudge(direction: 'left' | 'right' | 'up' | 'down', big: boolean): void {
    const element = this.selectedElement.value;
    if (element === null) {
      return;
    }
    const step = big ? NUDGE_BIG_MM : NUDGE_MM;
    const moves: Record<typeof direction, readonly [number, number]> = { left: [-step, 0], right: [step, 0], up: [0, -step], down: [0, step] };
    const [dx, dy] = moves[direction];
    this.placeElement(element.id, moveBox(this.boxOf(element), dx, dy), `nudge:${element.id}`);
  }

  /** The selected Element goes to the top of the stack. */
  toFront(): void {
    this.restack((element, rest) => [...rest, element]);
  }

  /** The selected Element goes to the bottom of the stack. */
  toBack(): void {
    this.restack((element, rest) => [element, ...rest]);
  }

  /** A copy of the selected Element, unlocked, 2 mm right and down (on tape appended), on top and selected. */
  duplicate(): void {
    const element = this.selectedElement.value;
    if (element === null || element.locked) {
      return;
    }
    this.addElement({ ...element, id: this.freeId(), locked: false, box: duplicateBox(this.boxOf(element), this.placement()) } as DesignElement);
  }

  /** Deletes the selected Element, with no confirm, and selects nothing. A Locked one stays. */
  deleteSelected(): void {
    const element = this.selectedElement.value;
    if (element === null || element.locked) {
      return;
    }
    this.edit({ elements: this.design.value.elements.filter((candidate) => candidate !== element) });
    this.select(null);
  }

  /** Adds an Image of a decoded picture on top, where new Elements go (centred on paper), and selects it. */
  addImage(source: RgbaImage): void {
    this.addElement({ ...newImage(this.freeId(), source, this.placement()), picture: new Picture(source) });
  }

  /**
   * Puts a decoded picture in the Image with this id, filling an empty slot or replacing its picture; its box and
   * Photo stay. Filling in, so a Locked Image takes it too.
   */
  setPicture(id: string, source: RgbaImage): void {
    const image = this.imageById(id);
    if (image !== null) {
      this.replaceElement({ ...image, picture: new Picture(source) });
    }
  }

  /** Remove picture: the Image with this id becomes an empty slot. */
  removePicture(id: string): void {
    const image = this.imageById(id);
    if (image?.picture !== undefined) {
      const { picture: _removed, ...slot } = image;
      this.replaceElement(slot);
    }
  }

  /** Photo (dithered) or Sharp, for the Image with this id; formatting, so a Locked Image takes it too. */
  setImagePhoto(id: string, photo: boolean): void {
    const image = this.imageById(id);
    if (image !== null) {
      this.replaceElement({ ...image, photo });
    }
  }

  private imageById(id: string): ImageElement | null {
    const element = this.design.value.elements.find((candidate) => candidate.id === id);
    return element?.kind === 'image' ? element : null;
  }

  /** Solid, dashed or dotted, for the selected Line; formatting, so a Locked Line takes it too. */
  setLineStyle(style: LineElement['style']): void {
    const line = this.selectedLine();
    if (line !== null) {
      this.replaceElement({ ...line, style });
    }
  }

  /** Turns the selected Line horizontal or vertical about its centre. It changes the box, so a Locked Line stays. */
  setLineOrientation(orientation: LineElement['orientation']): void {
    const line = this.selectedLine();
    if (line === null || line.orientation === orientation) {
      return;
    }
    if (line.locked) {
      this.refuseLocked();
      return;
    }
    const { x, y, w, h } = line.box;
    this.replaceElement({ ...line, orientation, box: { x: x + (w - h) / 2, y: y + (h - w) / 2, w: h, h: w } });
  }

  /** Thinner (-1) or Thicker (+1) by 0.1 mm about the Line's centre, within 0.1–5 mm. It changes the box, so a Locked Line stays. */
  stepLineThickness(steps: number): void {
    const line = this.selectedLine();
    if (line === null) {
      return;
    }
    if (line.locked) {
      this.refuseLocked();
      return;
    }
    const horizontal = line.orientation === 'horizontal';
    const { box } = line;
    const current = horizontal ? box.h : box.w;
    const { min, max, step } = LINE_THICKNESS_MM;
    const thickness = Math.min(max, Math.max(min, Math.round((current + steps * step) / step) * step));
    const shift = (current - thickness) / 2;
    this.replaceElement({
      ...line,
      box: horizontal ? { ...box, y: box.y + shift, h: thickness } : { ...box, x: box.x + shift, w: thickness },
    });
  }

  private selectedLine(): LineElement | null {
    const element = this.selectedElement.value;
    return element?.kind === 'line' ? element : null;
  }

  /** The padlock: Locks or unlocks the selected Element. */
  toggleLock(): void {
    const element = this.selectedElement.value;
    if (element !== null) {
      this.replaceElement({ ...element, locked: !element.locked });
    }
  }

  /** Something tried to move a Locked Element: the toast says how to unlock it. */
  refuseLocked(): void {
    clearTimeout(this.toastTimer);
    this.toast.value = 'canvas.lockedToast';
    this.toastTimer = setTimeout(() => {
      this.toast.value = null;
    }, TOAST_MS);
  }

  /** An Element's box in mm: its own, or for a Text as drawn (the text frame it follows, or hugging its text). */
  boxOf(element: DesignElement): Box {
    const drawn = this.drawnBoxes.value.get(element.id);
    return (element.kind === 'text' ? (drawn ?? element.box) : (element.box ?? drawn)) ?? { x: 0, y: 0, w: 0, h: 0 };
  }

  private addElement(element: DesignElement): void {
    this.edit({ elements: [...this.design.value.elements, element] });
    this.select(element.id);
  }

  private replaceElement(element: DesignElement, run: string | null = null): void {
    this.edit({ elements: this.design.value.elements.map((candidate) => (candidate.id === element.id ? element : candidate)) }, run);
  }

  /** Puts the selected, unlocked Element elsewhere in the stack. */
  private restack(place: (element: DesignElement, rest: readonly DesignElement[]) => DesignElement[]): void {
    const element = this.selectedElement.value;
    if (element === null || element.locked) {
      return;
    }
    this.edit({ elements: place(element, this.design.value.elements.filter((candidate) => candidate !== element)) });
  }

  private freeId(): string {
    return freeElementId(new Set(this.design.value.elements.map((element) => element.id)));
  }

  /** Where new Elements go on the selected Media, around the ones already drawn. */
  private placement(): PlacementContext {
    return { media: this.media.value, printableArea: this.layout.value.printableArea, boxes: [...this.drawnBoxes.value.values()] };
  }

  /** A warning chip was clicked: selects the first Element it names. */
  selectWarning(warning: LayoutWarning): void {
    this.select(warning.elements[0] ?? null);
  }

  setTapeLength(tapeLength: TapeLength): void {
    this.edit({ tapeLength });
  }

  /** Changes the Design and saves the Draft, as an Undo step of its own or of the run `run` names. */
  private edit(changes: Partial<Design>, run: string | null = null): void {
    // On Auto length tape, an auto-width Text that grew or shrank moves what follows it: part of the same step.
    const design = this.fitModel.reflow(this.design.value, { ...this.design.value, ...changes }, this.media.value);
    if (JSON.stringify(design) === JSON.stringify(this.design.value)) {
      return;
    }
    this.history.record(this.here(), run);
    this.design.value = design;
    this.saveDraft();
    this.edited();
  }

  /** Any edit: messages about the last one go. */
  private edited(): void {
    this.imageUnreadable.value = false;
    this.printError.value = null;
    this.dropBanner();
  }

  private saveDraft(): void {
    this.settings.saveDraft(this.design.value, this.designMedia);
  }

  /**
   * A single-Text Design made for another Media becomes this one's *Text* Template, and is saved for it; when the
   * user picked the Media, Undo takes that back (the Text's box included). Any other Design resets to a fresh one
   * when the user picked the Media, with nothing to undo, since its layout fits only its own Media; on opening it
   * stays as it is.
   */
  private followMedia(media: Media, undoable = false): void {
    if (media.id === this.designMedia.id) {
      return;
    }
    const single = isSingleText(this.design.value);
    if (!single && !undoable) {
      return;
    }
    if (single && undoable) {
      this.history.record(this.here(), null);
    } else {
      this.history.clear();
    }
    if (!single) {
      this.selected.value = null;
    }
    this.design.value = single ? followMedia(this.design.value, media) : freshDesign(media);
    this.designMedia = media;
    this.saveDraft();
  }

  /** A picked or dropped file was no image the browser could read: nothing changes. */
  rejectImage(): void {
    this.imageUnreadable.value = true;
  }

  /**
   * A single Text keeps its text and formatting and becomes the new Media's *Text* Template; Fit re-fits to it.
   * Any other Design made for another Media resets to a fresh one, behind the Switch-Media confirm when it has
   * content: the switch then waits in `mediaSwitch`.
   */
  selectMedia(media: Media): void {
    this.printError.value = null;
    if (media.id === this.media.value.id) {
      this.picked = true;
      return;
    }
    const resets = media.id !== this.designMedia.id && !isSingleText(this.design.value);
    if (resets && hasContent(this.design.value)) {
      this.mediaSwitch.value = { media, current: this.designMedia };
      return;
    }
    this.switchMedia(media);
  }

  /** Switch and clear, in the Switch-Media confirm. */
  confirmMediaSwitch(): void {
    const pending = this.mediaSwitch.value;
    if (pending !== null) {
      this.mediaSwitch.value = null;
      this.switchMedia(pending.media);
    }
  }

  /** Cancel, in the Switch-Media confirm: the Media and the Design stay. */
  cancelMediaSwitch(): void {
    this.mediaSwitch.value = null;
  }

  private switchMedia(media: Media): void {
    this.picked = true;
    this.dropBanner();
    this.media.value = media;
    this.followMedia(media, true);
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
    this.tapeType.value = selection.tapeType;
    // Any Draft but a single Text stays on its own Media; the reload dialog asks when that isn't Last printed Media.
    // One without content has nothing to lose: it starts new there without asking.
    if (!isSingleText(this.design.value)) {
      if (selection.media.id === this.designMedia.id) {
        return;
      }
      if (hasContent(this.design.value)) {
        this.reloadChoice.value = { draft: this.designMedia, current: selection.media };
      } else {
        this.startFresh(selection.media);
      }
      return;
    }
    this.media.value = selection.media;
    this.followMedia(selection.media);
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
    clearTimeout(this.toastTimer);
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
      const raster = rasterize(render(this.design.value, media, { measure: this.measure, language: this.language.value }).image);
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

