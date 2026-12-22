import { describe, expect, it } from 'vitest';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { DesignElement } from '../design/DesignElement.ts';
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
  it('appends a new Text after the docked Image too', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.editText({ text: 'Fach' });
    state.addImage(PICTURE);
    state.editImage({ side: 'right' });
    const image = state.layout.value.image!;

    state.addText();

    expect(state.selectedElement.value?.box?.x).toBeCloseTo(image.x + image.width + 2);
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
