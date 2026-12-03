import { describe, expect, it } from 'vitest';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import { mediaById } from '../media/catalogue.ts';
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

/** The Image methods never reach the device. */
function workbench(): { state: WorkbenchState; settings: BrowserSettings } {
  const settings = new BrowserSettings(memoryStorage());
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

    expect(state.design.value.image).toEqual({ source: PICTURE, side: 'left', heightMm: expect.closeTo(9.031, 3), photo: false });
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

    expect(state.design.value.image).toEqual({ source: OTHER, side: 'right', heightMm: 12, photo: true });
  });

  it('deletes the Image', () => {
    const { state } = workbench();
    state.addImage(PICTURE);

    state.removeImage();

    expect(state.design.value.image).toBeNull();
  });

  it('never saves the Image in the Draft, while still saving the text', () => {
    const { state, settings } = workbench();
    state.edit({ text: 'Box 3' });

    state.addImage(PICTURE);
    state.editImage({ photo: true });

    expect(settings.draft()).toMatchObject({ text: 'Box 3', image: null });
  });

  it('says when a file is no image it can read, keeping the Image it has', () => {
    const { state } = workbench();
    state.addImage(PICTURE);

    state.rejectImage();

    expect(state.imageUnreadable.value).toBe(true);
    expect(state.design.value.image?.source).toBe(PICTURE);
  });

  it('forgets the unreadable message with the next Image or edit', () => {
    const { state } = workbench();
    state.rejectImage();
    state.addImage(PICTURE);

    expect(state.imageUnreadable.value).toBe(false);

    state.rejectImage();
    state.edit({ text: 'x' });

    expect(state.imageUnreadable.value).toBe(false);
  });

  it('shrinks the Image to a narrower band on a Media switch and does not grow it back', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('paper-28x89'));
    state.addImage(PICTURE);
    state.editImage({ heightMm: 20 });

    state.selectMedia(mediaById('tape-12'));

    expect(state.design.value.image?.heightMm).toBeCloseTo(9.031, 3);

    state.selectMedia(mediaById('paper-28x89'));

    expect(state.design.value.image?.heightMm).toBeCloseTo(9.031, 3);
  });

  it('draws the Image as dots at its drawn size, and only again when that changes', () => {
    const { state } = workbench();
    state.selectMedia(mediaById('tape-12'));
    state.addImage(PICTURE);

    const dots = state.imageDots();
    state.edit({ text: 'Typing does not redraw it' });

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

    expect(state.design.value.image?.heightMm).toBe(6);
  });
});
