import { describe, expect, it } from 'vitest';
import type { DeviceApi } from '../api/DeviceApi.ts';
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

// Printable bands: 12 mm tape 9.031 mm, the 28 × 89 mm address label 25.315 mm.
describe('WorkbenchState Image', () => {
  it('adds an Image at the start, as tall as the band, cut sharp', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));

    state.addImage(PICTURE);

    expect(state.image.value).toEqual({ source: PICTURE, side: 'left', heightMm: expect.closeTo(9.031, 3), photo: false });
  });

  it('prints an Image without text', () => {
    const { state } = workbench();

    state.addImage(PICTURE);

    expect(state.layout.value.empty).toBe(false);
  });

  it('keeps side, size and Photo when the Image is replaced', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('paper-28x89'));
    state.addImage(PICTURE);
    state.editImage({ side: 'right', heightMm: 12, photo: true });

    state.addImage(OTHER);

    expect(state.image.value).toEqual({ source: OTHER, side: 'right', heightMm: 12, photo: true });
  });

  it('deletes the Image', () => {
    const { state } = workbench();
    state.addImage(PICTURE);

    state.removeImage();

    expect(state.image.value).toBeNull();
  });

  it('never saves the Image in the Draft, while still saving the text', () => {
    const { state, settings } = workbench();
    state.editText({ text: 'Box 3' });

    state.addImage(PICTURE);
    state.editImage({ photo: true });

    expect(settings.draft(state.media.value).design.elements).toEqual([expect.objectContaining({ text: 'Box 3' })]);
    expect(JSON.stringify(settings.draft(state.media.value))).not.toContain('source');
  });

  it('says when a file is no image it can read, keeping the Image it has', () => {
    const { state } = workbench();
    state.addImage(PICTURE);

    state.rejectImage();

    expect(state.imageUnreadable.value).toBe(true);
    expect(state.image.value?.source).toBe(PICTURE);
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

  it('shrinks the Image to a narrower band on a Media switch and does not grow it back', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('paper-28x89'));
    state.addImage(PICTURE);
    state.editImage({ heightMm: 20 });

    state.selectMedia(mediaById('tape-12'));

    expect(state.image.value?.heightMm).toBeCloseTo(9.031, 3);

    state.selectMedia(mediaById('paper-28x89'));

    expect(state.image.value?.heightMm).toBeCloseTo(9.031, 3);
  });

  it('draws the Image as dots at its drawn size, and only again when that changes', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.addImage(PICTURE);

    const dots = state.imageDots();
    state.editText({ text: 'Typing does not redraw it' });

    expect(dots).toMatchObject({ width: 160, height: 64 });
    expect(state.imageDots()).toBe(dots);

    state.editImage({ photo: true });

    expect(state.imageDots()).not.toBe(dots);
  });

  it('has no dots without an Image', () => {
    expect(workbench().state.imageDots()).toBeNull();
  });

  it('keeps the size on a Media switch when it fits', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('paper-28x89'));
    state.addImage(PICTURE);
    state.editImage({ heightMm: 6 });

    state.selectMedia(mediaById('tape-12'));

    expect(state.image.value?.heightMm).toBe(6);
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
