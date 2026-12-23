import { describe, expect, it } from 'vitest';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { Status } from '../api/Status.ts';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import type { TapeLength } from '../design/Design.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import { NEW_TEXT_FORMAT, textTemplateText } from '../design/newDesign.ts';
import { MEDIA, mediaById } from '../media/catalogue.ts';
import { BrowserSettings } from '../persistence/BrowserSettings.ts';
import { WorkbenchState } from './WorkbenchState.ts';

const fakeMeasure: TextMeasure = {
  measure: (line) => ({ widthEm: line.length * 0.5, ascentEm: 0.9, descentEm: 0.2 }),
};

/** A localStorage stand-in. */
function memoryStorage(): () => Storage {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  } satisfies Storage;
  return () => storage;
}

/** The Image and Design methods never reach the device. */
function workbench(settings = new BrowserSettings(memoryStorage())): { state: WorkbenchState; settings: BrowserSettings } {
  return { state: new WorkbenchState({} as DeviceApi, settings, fakeMeasure), settings };
}

const PICTURE = { width: 10, height: 4, data: new Uint8ClampedArray(10 * 4 * 4) };
const OTHER = { width: 3, height: 3, data: new Uint8ClampedArray(3 * 3 * 4) };

/** The selected Element, as an Image. */
function selectedImage(state: WorkbenchState): ImageElement {
  const element = state.selectedElement.value;
  if (element?.kind !== 'image') {
    throw new Error('no Image selected');
  }
  return element;
}

/** The selected Element, as a Barcode. */
function selectedQr(state: WorkbenchState): BarcodeElement {
  const element = state.selectedElement.value;
  if (element?.kind !== 'barcode') {
    throw new Error('no QR code selected');
  }
  return element;
}

/** The printer ready, so only the Design can block Print. */
function ready(state: WorkbenchState): void {
  state.poll.value = { kind: 'ok', status: { connected: true, busy: false } as Status };
}

describe('WorkbenchState QR codes', () => {
  const PAPER = mediaById('paper-28x89');

  it('adds an empty QR code on paper: a 20 mm square centred on top, error correction M, unlocked and selected', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);

    state.addQr();

    const code = selectedQr(state);
    expect(state.design.value.elements.at(-1)).toBe(code);
    expect(code).toMatchObject({ symbology: 'qr', data: '', options: { errorCorrection: 'M' }, locked: false });
    expect(code.box).toEqual({ x: expect.closeTo(36.609), y: expect.closeTo(4.1815), w: 20, h: 20 });
  });

  it('adds no QR code on tape', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    const before = state.design.value;

    state.addQr();

    expect(state.design.value).toBe(before);
    expect(state.canAddQr.value).toBe(false);
  });

  it('takes data typed into a QR code as one Undo step, a Locked one too', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);
    state.addQr();
    state.toggleLock();
    const id = selectedQr(state).id;

    state.setQrData(id, 'h');
    state.setQrData(id, 'ht');
    state.setQrData(id, 'https://example.com');
    expect(selectedQr(state).data).toBe('https://example.com');
    state.undo();

    expect(selectedQr(state).data).toBe('');
  });

  it('sets the error correction, a Locked QR code too', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);
    state.addQr();
    state.toggleLock();

    state.setQrErrorCorrection(selectedQr(state).id, 'H');

    expect(selectedQr(state).options.errorCorrection).toBe('H');
  });

  it('blocks Print with "QR code too small for its data" under 3 dots per module', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);
    state.addQr();
    const id = selectedQr(state).id;
    ready(state);
    state.setQrData(id, 'https://example.com');
    expect(state.blocker.value).toBeNull();

    state.placeElement(id, { x: 20, y: 4, w: 8, h: 8 });

    expect(state.blocker.value).toBe('footer.qrTooSmall');
  });

  it('has nothing to print with only an empty QR code', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);
    state.addQr();
    ready(state);

    expect(state.blocker.value).toBe('footer.empty');
  });

  it('asks for the Data field on a tap on the selected QR code or Enter', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);
    state.addQr();
    const before = state.qrDataRequest.value;

    state.tapSelected();
    state.startTyping();

    expect(state.qrDataRequest.value).toBe(before + 2);
    expect(state.typingRequest.value).toBe(0);
  });
});

// Printable areas: 12 mm tape 9.031 mm across, the 28 × 89 mm address label 81.534 × 25.315 mm from (5.842, 1.524).
describe('WorkbenchState Images', () => {
  const TAPE = mediaById('tape-12');
  const PAPER = mediaById('paper-28x89');

  it('adds an Image on paper centred on top, 20 mm tall at its picture\'s aspect ratio, sharp, unlocked and selected', () => {
    const { state } = workbench();
    state.selectMedia(PAPER);

    state.addImage(PICTURE);

    const image = selectedImage(state);
    expect(state.design.value.elements.at(-1)).toBe(image);
    expect(image).toMatchObject({ kind: 'image', locked: false, photo: false });
    expect(image.picture?.source).toBe(PICTURE);
    expect(image.box).toEqual({ x: expect.closeTo(21.609), y: expect.closeTo(4.1815), w: expect.closeTo(50), h: expect.closeTo(20) });
  });

  it('appends an Image on tape, as tall as the band', () => {
    const { state } = workbench();
    state.selectMedia(TAPE);
    state.addLine();
    const line = state.selectedElement.value!.box!;

    state.addImage(PICTURE);

    expect(selectedImage(state).box).toEqual({ x: line.x + line.w + 2, y: expect.closeTo(1.552), w: expect.closeTo(22.578), h: expect.closeTo(9.031) });
  });

  it('adds several Images, each with its own picture', () => {
    const { state } = workbench();

    state.addImage(PICTURE);
    state.addImage(OTHER);

    const images = state.design.value.elements.filter((element) => element.kind === 'image');
    expect(images.map((image) => image.picture?.source)).toEqual([PICTURE, OTHER]);
  });

  it('prints an Image without text', () => {
    const { state } = workbench();

    state.addImage(PICTURE);

    expect(state.layout.value.empty).toBe(false);
  });

  it('prints nothing for an empty slot, and fills it with a picture, keeping its box and Photo', () => {
    const { state } = workbench();
    state.addImage(PICTURE);
    state.setImagePhoto(state.selected.value!, true);
    state.removePicture(state.selected.value!);
    const slot = selectedImage(state);

    expect(slot.picture).toBeUndefined();
    expect(state.layout.value.empty).toBe(true);

    state.setPicture(slot.id, OTHER);

    expect(selectedImage(state)).toMatchObject({ box: slot.box, photo: true });
    expect(selectedImage(state).picture?.source).toBe(OTHER);
    expect(state.layout.value.empty).toBe(false);
  });

  it('fills, empties and formats a Locked Image, which is still kept in place', () => {
    const { state } = workbench();
    state.addImage(PICTURE);
    state.toggleLock();

    state.setPicture(selectedImage(state).id, OTHER);
    state.setImagePhoto(state.selected.value!, true);

    expect(selectedImage(state)).toMatchObject({ locked: true, photo: true });
    expect(selectedImage(state).picture?.source).toBe(OTHER);
  });

  it('shares the picture with a duplicate', () => {
    const { state } = workbench();
    state.addImage(PICTURE);
    const original = selectedImage(state);

    state.duplicate();

    expect(selectedImage(state).id).not.toBe(original.id);
    expect(selectedImage(state).picture).toBe(original.picture);
  });

  it('takes an added Image back with Undo, and brings its picture back with Redo', () => {
    const { state } = workbench();
    state.addImage(PICTURE);

    state.undo();

    expect(state.design.value.elements.some((element) => element.kind === 'image')).toBe(false);

    state.redo();

    expect(state.design.value.elements.find((element) => element.kind === 'image')).toMatchObject({ picture: { source: PICTURE } });
  });

  it('never saves a picture in the Draft: after a reload each Image is an empty slot with its box and Photo', () => {
    const { state, settings } = workbench();
    state.selectMedia(PAPER);
    state.addImage(PICTURE);
    state.setImagePhoto(state.selected.value!, true);
    const { id, box } = selectedImage(state);

    const reloaded = new WorkbenchState({} as DeviceApi, settings, fakeMeasure);
    reloaded.selectMedia(PAPER);

    expect(reloaded.design.value.elements.find((element) => element.id === id)).toEqual({ id, kind: 'image', box, locked: false, photo: true });
    expect(JSON.stringify(settings.draft(PAPER))).not.toContain('picture');
  });

  it('opens the file picker on a tap on the selected empty slot, and starts typing on a tap on the selected Text', () => {
    const { state } = workbench();
    state.addImage(PICTURE);
    state.tapSelected();

    expect(state.pictureRequest.value).toBeNull();

    state.removePicture(state.selected.value!);
    state.tapSelected();

    expect(state.pictureRequest.value).toEqual({ id: state.selected.value });
    expect(state.typingRequest.value).toBe(0);

    state.select(state.text.value.id);
    state.tapSelected();

    expect(state.typingRequest.value).toBe(1);
  });

  it("gives the phone's Image sheet the selected Image, else the only one, else none", () => {
    const { state } = workbench();

    expect(state.sheetImage.value).toBeNull();

    state.addImage(PICTURE);
    const first = state.selected.value;
    state.select(null);

    expect(state.sheetImage.value?.id).toBe(first);

    state.addImage(OTHER);
    state.select(null);

    expect(state.sheetImage.value).toBeNull();

    state.select(first);

    expect(state.sheetImage.value?.id).toBe(first);
  });

  it('says when a file is no image it can read, adding and changing nothing', () => {
    const { state } = workbench();
    state.addImage(PICTURE);
    const before = state.design.value;

    state.rejectImage();

    expect(state.imageUnreadable.value).toBe(true);
    expect(state.design.value).toBe(before);
  });

  it('forgets the unreadable message with the next Image or edit', () => {
    const { state } = workbench();
    state.rejectImage();
    state.addImage(PICTURE);

    expect(state.imageUnreadable.value).toBe(false);

    state.rejectImage();
    state.editText({ text: 'x' });

    expect(state.imageUnreadable.value).toBe(false);
  });
});

describe('WorkbenchState Design and Draft', () => {
  const TAPE = mediaById('tape-12');
  const PAPER = mediaById('paper-28x89');

  it("opens on the Media's Text Template without a Draft", () => {
    const { state } = workbench();

    expect(state.design.value.elements).toEqual([textTemplateText('e1', NEW_TEXT_FORMAT, MEDIA[0])]);
    expect(state.text.value).toBe(state.design.value.elements[0]);
  });

  it('saves the Draft with its Media on every edit', () => {
    const { state, settings } = workbench();
    state.selectMedia(PAPER);

    state.editText({ text: 'Box 3', bold: true });
    state.setTapeLength({ mode: 'fixed', fixedCm: 7.5 });

    expect(settings.draft(TAPE)).toEqual({
      mediaId: 'paper-28x89',
      design: { elements: [{ ...textTemplateText('e1', NEW_TEXT_FORMAT, PAPER), text: 'Box 3', bold: true }], tapeLength: { mode: 'fixed', fixedCm: 7.5 } },
    });
  });

  it("turns a single Text into each new Media's Text Template, keeping its text and formatting", () => {
    const { state } = workbench();
    state.selectMedia(TAPE);
    state.editText({ text: 'Keller', sizePt: 24 });

    state.selectMedia(PAPER);

    expect(state.text.value).toMatchObject({ box: null, locked: true, autoWidth: false, text: 'Keller', sizePt: 24 });

    state.selectMedia(TAPE);

    expect(state.text.value).toMatchObject({ box: null, locked: false, autoWidth: true, text: 'Keller', sizePt: 24 });
  });

  it('keeps a single Text with a box when the Draft opens on its own Media', () => {
    const settings = new BrowserSettings(memoryStorage());
    const boxed = { ...textTemplateText('e1', { ...NEW_TEXT_FORMAT, text: 'Keller' }, MEDIA[0]), box: { x: 12, y: 1, w: 20, h: 5 } };
    settings.saveDraft({ elements: [boxed], tapeLength: { mode: 'auto', fixedCm: 4 } }, MEDIA[0]);

    expect(workbench(settings).state.text.value).toEqual(boxed);
  });

  it('lets a single-Text Draft made on another Media follow the Media it opens on', () => {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft({ elements: [{ ...textTemplateText('e1', { ...NEW_TEXT_FORMAT, text: 'Keller' }, PAPER), box: { x: 12, y: 1, w: 20, h: 5 } }], tapeLength: { mode: 'auto', fixedCm: 4 } }, PAPER);

    const { state } = workbench(settings);

    expect(MEDIA[0].kind).toBe('tape');
    expect(state.text.value).toMatchObject({ box: null, locked: false, autoWidth: true, text: 'Keller' });
  });

  it('lays out the edited Text', () => {
    const { state } = workbench();

    state.editText({ text: 'Test' });

    expect(state.textLayout.value.lines.map((line) => line.text)).toEqual(['Test']);
  });
});

describe('WorkbenchState selection and warning chips', () => {
  const PAPER = mediaById('paper-28x89');
  const boxedText = (id: string, text: string, box: { x: number; y: number; w: number; h: number }) => ({
    ...textTemplateText(id, { ...NEW_TEXT_FORMAT, text, fit: 'none' as const }, PAPER),
    box,
    locked: false,
  });

  /** A Workbench on paper with a Line and two Texts too large for their boxes, from the Draft. */
  function crowded(): WorkbenchState {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft(
      {
        elements: [
          { id: 'cut', kind: 'line', box: { x: 10, y: 14, w: 60, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'dashed' },
          boxedText('first', 'Keller', { x: 10, y: 3, w: 4, h: 2 }),
          boxedText('second', 'Regal', { x: 40, y: 3, w: 4, h: 2 }),
        ],
        tapeLength: { mode: 'auto', fixedCm: 4 },
      },
      PAPER,
    );
    const { state } = workbench(settings);
    state.selectMedia(PAPER);
    return state;
  }

  it('selects nothing at first, and the toolbar edits the first Text', () => {
    const state = crowded();

    expect(state.selected.value).toBeNull();
    expect(state.text.value.id).toBe('first');
  });

  it('selects the first Element a warning chip names, and edits that Text', () => {
    const state = crowded();
    const clipped = state.layout.value.warnings.find((warning) => warning.kind === 'text-clipped')!;
    expect(clipped.elements).toEqual(['first', 'second']);

    state.selectWarning(clipped);
    state.editText({ text: 'Fach' });

    expect(state.selected.value).toBe('first');
    expect(state.design.value.elements.map((element) => (element.kind === 'text' ? element.text : element.kind))).toEqual(['line', 'Fach', 'Regal']);
  });

  it('edits the selected Text', () => {
    const state = crowded();

    state.select('second');
    state.editText({ bold: true });

    expect(state.text.value).toMatchObject({ id: 'second', bold: true });
  });

  it('forgets a selection whose Element is gone', () => {
    const state = crowded();
    state.select('second');

    state.selectMedia(mediaById('tape-12'));
    state.selectMedia(PAPER);

    expect(state.selected.value).toBe('second');
    state.select('missing');
    expect(state.selected.value).toBeNull();
  });
});

describe('WorkbenchState placing Elements', () => {
  const PAPER = mediaById('paper-28x89');
  const line = (id: string, box: { x: number; y: number; w: number; h: number }, locked = false) =>
    ({ id, kind: 'line', box, locked, orientation: 'horizontal', style: 'solid' }) as const;
  const boxedText = (id: string, text: string, box: { x: number; y: number; w: number; h: number }, locked = false) => ({
    ...textTemplateText(id, { ...NEW_TEXT_FORMAT, text, fit: 'none' as const }, PAPER),
    box,
    locked,
  });

  /** A Workbench on the address label with these Elements from the Draft. A single Text would follow the Media. */
  function onPaper(...elements: DesignElement[]): WorkbenchState {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft({ elements, tapeLength: { mode: 'auto', fixedCm: 4 } }, PAPER);
    const { state } = workbench(settings);
    state.selectMedia(PAPER);
    return state;
  }

  const ids = (state: WorkbenchState) => state.design.value.elements.map((element) => element.id);

  it('adds a Text on top and selects it', () => {
    const state = onPaper(line('cut', { x: 10, y: 14, w: 60, h: 0.5 }));

    state.addText();

    expect(ids(state)).toEqual(['cut', 'e1']);
    expect(state.selected.value).toBe('e1');
    expect(state.selectedElement.value).toMatchObject({ kind: 'text', locked: false, box: { w: 40, h: 10 } });
  });

  it('adds a Line on top and selects it', () => {
    const state = onPaper();

    state.addLine();

    expect(state.selectedElement.value).toMatchObject({ id: 'e1', kind: 'line', box: { w: 30, h: 0.5 } });
  });

  it('moves an Element to a new box and saves the Draft', () => {
    const state = onPaper(line('cut', { x: 10, y: 14, w: 60, h: 0.5 }));

    state.placeElement('cut', { x: 12, y: 10, w: 60, h: 0.5 });

    expect(state.design.value.elements[0]?.box).toEqual({ x: 12, y: 10, w: 60, h: 0.5 });
  });

  it('gives the frame-following Text a real box when it is moved', () => {
    const state = onPaper({ ...textTemplateText('e1', { ...NEW_TEXT_FORMAT, text: 'Fach' }, PAPER), locked: false }, line('cut', { x: 10, y: 20, w: 6, h: 0.5 }));

    state.placeElement('e1', { x: 20, y: 5, w: 30, h: 10 });

    expect(state.design.value.elements[0]?.box).toEqual({ x: 20, y: 5, w: 30, h: 10 });
  });

  it('turns auto width off when a Text is made wider or narrower by hand, but not when it is moved', () => {
    const state = onPaper({ ...boxedText('t', 'Fach', { x: 10, y: 5, w: 30, h: 10 }), autoWidth: true }, line('cut', { x: 10, y: 20, w: 6, h: 0.5 }));

    state.placeElement('t', { x: 12, y: 5, w: 30, h: 10 });
    expect(state.text.value.autoWidth).toBe(true);

    state.placeElement('t', { x: 12, y: 5, w: 35, h: 10 });
    expect(state.text.value.autoWidth).toBe(false);
  });

  it('nudges the selected Element by 0.5 mm, or 5 mm', () => {
    const state = onPaper(line('cut', { x: 10, y: 14, w: 60, h: 0.5 }));
    state.select('cut');

    state.nudge('right', false);
    state.nudge('up', true);

    expect(state.design.value.elements[0]?.box).toEqual({ x: 10.5, y: 9, w: 60, h: 0.5 });
  });

  it('moves nothing Locked and says so in a toast', () => {
    const state = onPaper(line('cut', { x: 10, y: 14, w: 60, h: 0.5 }, true));
    state.select('cut');

    state.nudge('left', false);
    state.placeElement('cut', { x: 0, y: 0, w: 5, h: 0.5 });

    expect(state.design.value.elements[0]?.box).toEqual({ x: 10, y: 14, w: 60, h: 0.5 });
    expect(state.toast.value).toBe('canvas.lockedToast');
  });

  it('brings the selected Element to the front or sends it to the back', () => {
    const state = onPaper(line('a', { x: 10, y: 4, w: 6, h: 0.5 }), line('b', { x: 10, y: 8, w: 6, h: 0.5 }), line('c', { x: 10, y: 12, w: 6, h: 0.5 }));

    state.select('a');
    state.toFront();
    expect(ids(state)).toEqual(['b', 'c', 'a']);

    state.select('c');
    state.toBack();
    expect(ids(state)).toEqual(['c', 'b', 'a']);
  });

  it('duplicates the selected Element 2 mm right and down, unlocked, on top and selected, keeping its Field', () => {
    const state = onPaper(
      { ...boxedText('t', 'Fach', { x: 10, y: 5, w: 30, h: 10 }), field: { template: 'x', key: 'y' } },
      line('cut', { x: 10, y: 20, w: 6, h: 0.5 }),
    );
    state.select('t');

    state.duplicate();

    expect(ids(state)).toEqual(['t', 'cut', 'e1']);
    expect(state.selectedElement.value).toMatchObject({
      id: 'e1',
      text: 'Fach',
      locked: false,
      field: { template: 'x', key: 'y' },
      box: { x: 12, y: 7, w: 30, h: 10 },
    });
  });

  it('deletes the selected Element and selects nothing', () => {
    const state = onPaper(line('a', { x: 10, y: 4, w: 6, h: 0.5 }), line('b', { x: 10, y: 8, w: 6, h: 0.5 }));
    state.select('a');

    state.deleteSelected();

    expect(ids(state)).toEqual(['b']);
    expect(state.selected.value).toBeNull();
  });

  it('flips the lock of the selected Element and then refuses to restack, duplicate or delete it', () => {
    const state = onPaper(line('a', { x: 10, y: 4, w: 6, h: 0.5 }), line('b', { x: 10, y: 8, w: 6, h: 0.5 }));
    state.select('a');

    state.toggleLock();
    state.toFront();
    state.duplicate();
    state.deleteSelected();

    expect(ids(state)).toEqual(['a', 'b']);
    expect(state.selectedElement.value?.locked).toBe(true);
    state.toggleLock();
    expect(state.selectedElement.value?.locked).toBe(false);
  });
});

describe('WorkbenchState Line controls', () => {
  const PAPER = mediaById('paper-28x89');

  function withLine(): WorkbenchState {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft(
      {
        elements: [
          { id: 'cut', kind: 'line', box: { x: 10, y: 14, w: 30, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'solid' },
          { id: 'other', kind: 'line', box: { x: 10, y: 4, w: 30, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'solid' },
        ],
        tapeLength: { mode: 'auto', fixedCm: 4 },
      },
      PAPER,
    );
    const { state } = workbench(settings);
    state.selectMedia(PAPER);
    state.select('cut');
    return state;
  }

  it('sets the style of the selected Line', () => {
    const state = withLine();

    state.setLineStyle('dotted');

    expect(state.selectedElement.value).toMatchObject({ style: 'dotted' });
  });

  it('turns the selected Line upright about its centre', () => {
    const state = withLine();

    state.setLineOrientation('vertical');

    expect(state.selectedElement.value).toMatchObject({ orientation: 'vertical', box: { x: 24.75, y: -0.75, w: 0.5, h: 30 } });
  });

  it('makes the selected Line thicker or thinner in 0.1 mm steps about its centre, within 0.1–5 mm', () => {
    const state = withLine();

    state.stepLineThickness(1);
    const box = state.selectedElement.value!.box!;
    expect(box.h).toBeCloseTo(0.6);
    expect(box.y).toBeCloseTo(13.95);

    for (let i = 0; i < 10; i++) {
      state.stepLineThickness(-1);
    }
    expect(state.selectedElement.value!.box!.h).toBeCloseTo(0.1);
  });

  it('keeps the thickness of a Locked Line, since that is its size, and says so', () => {
    const state = withLine();
    state.toggleLock();

    state.stepLineThickness(1);

    expect(state.selectedElement.value!.box).toEqual({ x: 10, y: 14, w: 30, h: 0.5 });
    expect(state.toast.value).toBe('canvas.lockedToast');
  });
});

describe('WorkbenchState new Elements on tape', () => {
  it('appends a new Text after an Image', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.addImage(PICTURE);
    const image = selectedImage(state).box;

    state.addText();

    expect(state.selectedElement.value?.box?.x).toBeCloseTo(image.x + image.w + 2);
  });

  it('appends a new Text 2 mm after the right-most Element as drawn, not the first or last in the list', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.addLine();
    state.placeElement(state.selected.value!, { x: 80, y: 5, w: 30, h: 0.5 });
    state.addLine();
    state.placeElement(state.selected.value!, { x: 40, y: 5, w: 30, h: 0.5 });

    state.addText();

    expect(state.selectedElement.value?.box?.x).toBeCloseTo(112);
  });
});

describe('WorkbenchState switching Media with more than one Element', () => {
  const TAPE = mediaById('tape-12');
  const PAPER = mediaById('paper-28x89');
  const cut = { id: 'cut', kind: 'line', box: { x: 40, y: 5, w: 10, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'solid' } as const;

  /** A Workbench on 12 mm tape with these Elements from the Draft. */
  function onTape(...elements: DesignElement[]): WorkbenchState {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft({ elements, tapeLength: { mode: 'fixed', fixedCm: 7 } }, TAPE);
    const { state } = workbench(settings);
    state.selectMedia(TAPE);
    return state;
  }

  it('asks first when the Design has content, naming both Media, and changes nothing yet', () => {
    const state = onTape(textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE), cut);
    const before = state.design.value;

    state.selectMedia(PAPER);

    expect(state.mediaSwitch.value).toEqual({ media: PAPER, current: TAPE });
    expect(state.media.value).toBe(TAPE);
    expect(state.design.value).toBe(before);
  });

  it('switches and resets to a fresh Design for the new Media once confirmed', () => {
    const state = onTape(textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE), cut);
    state.selectMedia(PAPER);

    state.confirmMediaSwitch();

    expect(state.mediaSwitch.value).toBeNull();
    expect(state.media.value).toBe(PAPER);
    expect(state.design.value.elements).toEqual([textTemplateText('e1', NEW_TEXT_FORMAT, PAPER)]);
  });

  it('cannot undo the clearing, which would bring a layout back onto a Media it does not fit', () => {
    const state = onTape(textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE), cut);
    state.addLine();
    state.selectMedia(PAPER);

    state.confirmMediaSwitch();

    expect(state.canUndo.value).toBe(false);
  });

  it('keeps everything when cancelled', () => {
    const state = onTape(textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE), cut);
    const before = state.design.value;
    state.selectMedia(PAPER);

    state.cancelMediaSwitch();

    expect(state.mediaSwitch.value).toBeNull();
    expect(state.media.value).toBe(TAPE);
    expect(state.design.value).toBe(before);
  });

  it('resets without asking when nothing is filled in and nothing was added', () => {
    const empty = textTemplateText('a', NEW_TEXT_FORMAT, TAPE);
    const state = onTape(empty, { ...empty, id: 'b' });

    state.selectMedia(PAPER);

    expect(state.mediaSwitch.value).toBeNull();
    expect(state.media.value).toBe(PAPER);
    expect(state.design.value.elements).toEqual([textTemplateText('e1', NEW_TEXT_FORMAT, PAPER)]);
  });

  it('gives an empty Design the new Media\'s Text Template', () => {
    const state = onTape();

    state.selectMedia(PAPER);

    expect(state.design.value.elements).toEqual([textTemplateText('e1', NEW_TEXT_FORMAT, PAPER)]);
  });

  it('asks nothing when the Media picked is the one shown', () => {
    const state = onTape(cut);

    state.selectMedia(TAPE);

    expect(state.mediaSwitch.value).toBeNull();
  });
});

// 12 mm tape, band 1.552–10.583 mm: Fit draws at 9.031 / 1.15 = 7.853 mm, so 'Kel' (1.5 em) is 11.779 mm wide
// and 'Keller' (3 em) 23.559 mm.
describe('WorkbenchState auto width on tape', () => {
  const TAPE = mediaById('tape-12');
  const TOP = 1.552;
  const BAND = 9.031;
  const KEL = 11.779;
  const KELLER = 23.559;
  const autoText = (id: string, text: string, x: number) => ({
    ...textTemplateText(id, { ...NEW_TEXT_FORMAT, text }, TAPE),
    box: { x, y: TOP, w: 40, h: BAND },
  });
  const line = (id: string, x: number, locked = false) =>
    ({ id, kind: 'line', box: { x, y: 5, w: 10, h: 0.5 }, locked, orientation: 'horizontal', style: 'solid' }) as const;

  /** A Workbench on 12 mm tape with these Elements from the Draft. */
  function onTape(elements: DesignElement[], tapeLength: TapeLength = { mode: 'auto', fixedCm: 4 }): WorkbenchState {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft({ elements, tapeLength }, TAPE);
    const { state } = workbench(settings);
    state.selectMedia(TAPE);
    return state;
  }

  const boxOf = (state: WorkbenchState, id: string) => state.design.value.elements.find((element) => element.id === id)!.box!;

  it('moves every Element at or past the old right edge as the Text grows, Locked ones included; overlapping ones stay', () => {
    const state = onTape([autoText('t', 'Kel', 20), line('after', 20 + KEL), line('locked', 60, true), line('over', 25)]);
    state.select('t');

    state.editText({ text: 'Keller' });

    expect(boxOf(state, 'after').x).toBeCloseTo(20 + KELLER, 2);
    expect(boxOf(state, 'locked').x).toBeCloseTo(60 + KELLER - KEL, 2);
    expect(boxOf(state, 'over').x).toBe(25);
    expect(boxOf(state, 't')).toEqual({ x: 20, y: TOP, w: expect.closeTo(KELLER, 2), h: BAND });
  });

  it('pulls them back as the Text shrinks, and Undo takes the push back with the typing', () => {
    const state = onTape([autoText('t', 'Keller', 20), line('after', 50)]);
    state.select('t');

    state.editText({ text: 'Kel' });

    expect(boxOf(state, 'after').x).toBeCloseTo(50 - KELLER + KEL, 2);

    state.undo();

    expect(boxOf(state, 'after').x).toBe(50);
  });

  it('adds up the pushes of several auto-width Texts', () => {
    const state = onTape([autoText('a', 'Kel', 20), { ...autoText('b', 'Kel', 20 + KEL + 2) }, line('after', 20 + 2 * KEL + 4)]);
    state.select('a');
    state.editText({ text: 'Keller' });
    state.select('b');
    state.editText({ text: 'Keller' });

    expect(boxOf(state, 'b').x).toBeCloseTo(20 + KELLER + 2, 2);
    expect(boxOf(state, 'after').x).toBeCloseTo(20 + 2 * KELLER + 4, 2);
  });

  it('pushes when the tape turns from Fixed to Auto length', () => {
    const state = onTape([autoText('t', 'Kel', 20), line('after', 60)], { mode: 'fixed', fixedCm: 10 });

    state.setTapeLength({ mode: 'auto', fixedCm: 10 });

    expect(boxOf(state, 'after').x).toBeCloseTo(60 - 40 + KEL, 2);
  });

  it('pushes from the frame-following Text too', () => {
    // 'Kel' keeps the 4 cm tape, frame ending at 29.5 mm; 'Kellerregal' (5.5 em, 43.191 mm) ends it at 53.691 mm.
    const state = onTape([{ ...textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Kel' }, TAPE) }, line('after', 31.5)]);

    state.editText({ text: 'Kellerregal' });

    expect(boxOf(state, 'after').x).toBeCloseTo(31.5 + 53.691 - 29.5, 2);
  });

  it('pushes nothing on Fixed length, where the box keeps its width', () => {
    const state = onTape([autoText('t', 'Kel', 20), line('after', 60)], { mode: 'fixed', fixedCm: 10 });
    state.select('t');

    state.editText({ text: 'Keller' });

    expect(boxOf(state, 'after').x).toBe(60);
    expect(boxOf(state, 't').w).toBe(40);
  });

  it('turns auto width on with the toolbar toggle, hugging the text and pulling what follows', () => {
    const state = onTape([{ ...autoText('t', 'Kel', 20), autoWidth: false }, line('after', 60)]);
    state.select('t');

    state.setAutoWidth(true);

    expect(state.text.value.autoWidth).toBe(true);
    expect(boxOf(state, 't').w).toBeCloseTo(KEL, 2);
    expect(boxOf(state, 'after').x).toBeCloseTo(60 - 40 + KEL, 2);
  });

  it('turning it off keeps the width the Text has', () => {
    const state = onTape([autoText('t', 'Kel', 20)]);
    state.select('t');
    state.editText({ text: 'Keller' });

    state.setAutoWidth(false);

    expect(state.text.value.autoWidth).toBe(false);
    expect(boxOf(state, 't').w).toBeCloseTo(KELLER, 2);
  });

  it('turning it off gives the frame-following Text a real box', () => {
    const state = onTape([textTemplateText('t', { ...NEW_TEXT_FORMAT, text: 'Kel' }, TAPE), line('after', 40)]);

    state.setAutoWidth(false);

    expect(state.text.value).toMatchObject({ autoWidth: false, box: { x: 10.5, y: expect.closeTo(TOP, 2), w: 19, h: expect.closeTo(BAND, 2) } });
  });

  it('turns auto width off when the box is resized by hand on tape', () => {
    const state = onTape([autoText('t', 'Kel', 20)]);
    state.select('t');
    // As drawn: hugging 'Kel', not the 40 mm the Draft holds.
    const box = state.boxOf(state.selectedElement.value!);

    state.placeElement('t', { ...box, x: 22 });
    expect(state.text.value.autoWidth).toBe(true);

    state.placeElement('t', { ...box, w: 30 });
    expect(state.text.value.autoWidth).toBe(false);
  });
});

describe('WorkbenchState Undo and Redo', () => {
  const PAPER = mediaById('paper-28x89');
  const cut = { id: 'cut', kind: 'line', box: { x: 10, y: 14, w: 60, h: 0.5 }, locked: false, orientation: 'horizontal', style: 'solid' } as const;

  function onPaper(): { state: WorkbenchState; settings: BrowserSettings } {
    const settings = new BrowserSettings(memoryStorage());
    settings.saveDraft({ elements: [{ ...textTemplateText('t', NEW_TEXT_FORMAT, PAPER), locked: false }, cut], tapeLength: { mode: 'auto', fixedCm: 4 } }, PAPER);
    const { state } = workbench(settings);
    state.selectMedia(PAPER);
    return { state, settings };
  }

  const ids = (state: WorkbenchState) => state.design.value.elements.map((element) => element.id);
  const cutBox = (state: WorkbenchState) => state.design.value.elements.find((element) => element.id === 'cut')?.box;

  it('has nothing to undo or redo at first', () => {
    const { state } = onPaper();

    expect(state.canUndo.value).toBe(false);
    expect(state.canRedo.value).toBe(false);
  });

  it('undoes and redoes an edit, saving the Draft each time', () => {
    const { state, settings } = onPaper();
    state.addLine();

    state.undo();
    expect(ids(state)).toEqual(['t', 'cut']);
    expect(settings.draft(PAPER).design.elements).toHaveLength(2);
    expect(state.canRedo.value).toBe(true);

    state.redo();
    expect(ids(state)).toEqual(['t', 'cut', 'e1']);
    expect(settings.draft(PAPER).design.elements).toHaveLength(3);
  });

  it('selects nothing when Undo takes the selected Element away', () => {
    const { state } = onPaper();
    state.addLine();

    state.undo();

    expect(state.selected.value).toBeNull();
  });

  it('drops what could be redone with a new edit', () => {
    const { state } = onPaper();
    state.addLine();
    state.undo();

    state.addText();

    expect(state.canRedo.value).toBe(false);
  });

  it('takes a run of nudges back in one step', () => {
    const { state } = onPaper();
    state.select('cut');
    state.nudge('right', false);
    state.nudge('right', false);
    state.nudge('down', true);

    state.undo();

    expect(cutBox(state)).toEqual(cut.box);
    expect(state.canUndo.value).toBe(false);
  });

  it('takes one drag back in one step, however often it moved', () => {
    const { state } = onPaper();
    state.placeElement('cut', { ...cut.box, x: 11 }, 'drag-1');
    state.placeElement('cut', { ...cut.box, x: 12 }, 'drag-1');
    state.placeElement('cut', { ...cut.box, x: 20 }, 'drag-2');

    state.undo();
    expect(cutBox(state)?.x).toBe(12);
    state.undo();
    expect(cutBox(state)?.x).toBe(10);
  });

  it('takes a run of typing in one Text back in one step, ended by another kind of edit or a new selection', () => {
    const { state } = onPaper();
    state.select('t');
    state.editText({ text: 'F' });
    state.editText({ text: 'Fa' });
    state.editText({ bold: true });
    state.editText({ text: 'Fac' });
    state.editText({ text: 'Fach' });
    state.select('cut');
    state.select('t');
    state.editText({ text: 'Fach 2' });

    state.undo();
    expect(state.text.value.text).toBe('Fach');
    state.undo();
    expect(state.text.value.text).toBe('Fa');
    state.undo();
    expect(state.text.value).toMatchObject({ text: 'Fa', bold: false });
    state.undo();
    expect(state.text.value.text).toBe('');
  });

  it('takes back a Media switch that turned the single Text into the new Media’s Template, box included', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.editText({ text: 'Fach' });
    state.placeElement('e1', { x: 20, y: 1, w: 30, h: 8 });

    state.selectMedia(PAPER);
    expect(state.text.value.box).toBeNull();
    state.undo();

    expect(state.text.value).toMatchObject({ text: 'Fach', box: { x: 20, y: 1, w: 30, h: 8 } });
  });

  it('records no step for an edit that changes nothing, so Redo stays', () => {
    const { state } = onPaper();
    state.select('cut');
    state.setLineStyle('dashed');
    state.undo();

    state.setLineStyle('solid');

    expect(state.canRedo.value).toBe(true);
  });
});
