import { describe, expect, it } from 'vitest';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { DeviceInfo } from '../api/DeviceInfo.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import { freshDesign, NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, textTemplateText } from '../design/newDesign.ts';
import type { TextMeasure } from '../design/TextMeasure.ts';
import { mediaById } from '../media/catalogue.ts';
import { BrowserSettings } from '../persistence/BrowserSettings.ts';
import { templateById, templateDesign } from '../templates/catalogue.ts';
import { memoryStorage } from '../testing/memoryStorage.ts';
import { WorkbenchState } from './WorkbenchState.ts';

const fakeMeasure: TextMeasure = {
  measure: (line) => ({ widthEm: line.length * 0.5, ascentEm: 0.9, descentEm: 0.2 }),
};

const SHIPPING = mediaById('paper-54x101');
const ADDRESS = mediaById('paper-28x89');
const TAPE = mediaById('tape-12');
const SPOOLS = templateById('paper-54x101-filament-spools')!;
const TEXT = templateById('text')!;

/** A Workbench on a Draft of `elements` made for `media`, or on a fresh Design without one. */
function workbench(draft?: { media: typeof SHIPPING; elements: readonly DesignElement[] }, lastMedia: DeviceInfo['lastMedia'] = {}): WorkbenchState {
  const settings = new BrowserSettings(memoryStorage());
  if (draft !== undefined) {
    settings.saveDraft({ elements: draft.elements, tapeLength: NEW_TAPE_LENGTH }, draft.media);
  }
  const api = { device: async () => ({ lastMedia }) } as unknown as DeviceApi;
  return new WorkbenchState(api, settings, fakeMeasure);
}

/** A Workbench showing the untouched spool Template on Shipping. */
function onSpools(): WorkbenchState {
  const state = workbench();
  state.applyTemplate(SPOOLS, SHIPPING);
  return state;
}

function idOf(state: WorkbenchState, key: string): string {
  const element = state.design.value.elements.find((candidate) => candidate.field?.key === key);
  if (element === undefined) {
    throw new Error(`no Field ${key}`);
  }
  return element.id;
}

describe('WorkbenchState applying a Template', () => {
  it('switches to the Template’s Media and seeds its Fields, without asking when the Design is untouched', () => {
    const state = onSpools();

    expect(state.templateApply.value).toBeNull();
    expect(state.media.value).toBe(SHIPPING);
    expect(state.design.value).toEqual(templateDesign(SPOOLS, SHIPPING, NEW_TAPE_LENGTH));
    expect(state.selected.value).toBeNull();
  });

  it('asks first when the Design has content, and changes nothing yet', () => {
    const state = workbench();
    state.editText({ text: 'Keller' });
    const before = state.design.value;

    state.applyTemplate(SPOOLS, SHIPPING);

    expect(state.templateApply.value).toEqual({ template: SPOOLS, media: SHIPPING, current: state.media.value });
    expect(state.design.value).toBe(before);
  });

  it('applies once confirmed', () => {
    const state = workbench();
    state.editText({ text: 'Keller' });
    state.applyTemplate(SPOOLS, SHIPPING);

    state.confirmTemplateApply();

    expect(state.templateApply.value).toBeNull();
    expect(state.media.value).toBe(SHIPPING);
    expect(state.design.value.elements).toHaveLength(SPOOLS.fields.length);
  });

  it('keeps everything when cancelled', () => {
    const state = workbench();
    state.editText({ text: 'Keller' });
    const media = state.media.value;
    state.applyTemplate(SPOOLS, SHIPPING);

    state.cancelTemplateApply();

    expect(state.templateApply.value).toBeNull();
    expect(state.media.value).toBe(media);
    expect(state.text.value.text).toBe('Keller');
  });

  it('takes the switch and the Template back as one Undo step, and Redo does both again', () => {
    const state = workbench();
    state.editText({ text: 'Keller' });
    const media = state.media.value;
    const before = state.design.value;
    state.applyTemplate(SPOOLS, SHIPPING);
    state.confirmTemplateApply();

    state.undo();
    expect(state.media.value).toBe(media);
    expect(state.design.value).toEqual(before);

    state.redo();
    expect(state.media.value).toBe(SHIPPING);
    expect(state.design.value.elements).toHaveLength(SPOOLS.fields.length);
  });

  it('applies *Text* on the Media it was picked for', () => {
    const state = onSpools();
    state.setQrData(idOf(state, 'left-link'), 'https://example.com');

    state.applyTemplate(TEXT, SHIPPING);
    state.confirmTemplateApply();

    expect(state.design.value).toEqual(freshDesign(SHIPPING));
  });

  it('marks the Template in use', () => {
    const state = workbench();
    expect(state.templateInUse.value).toBe('text');

    state.applyTemplate(SPOOLS, SHIPPING);

    expect(state.templateInUse.value).toBe(SPOOLS.id);
  });

  it('saves the Template with its Media in the Draft', () => {
    const settings = new BrowserSettings(memoryStorage());
    const state = new WorkbenchState({} as DeviceApi, settings, fakeMeasure);

    state.applyTemplate(SPOOLS, SHIPPING);

    expect(settings.draft(ADDRESS)).toEqual({ mediaId: SHIPPING.id, design: templateDesign(SPOOLS, SHIPPING, NEW_TAPE_LENGTH) });
  });
});

describe('WorkbenchState with Fields', () => {
  it('counts an untouched Template as nothing to print', () => {
    expect(onSpools().layout.value.empty).toBe(true);
  });

  it('draws and prints untouched prefills in the UI language', () => {
    const state = onSpools();
    const caption = idOf(state, 'left-drying-caption');

    state.setLanguage('de');

    expect(state.layout.value.texts.find((text) => text.id === caption)?.lines.map((line) => line.text)).toEqual(['Trocknung:']);
  });

  it('shows the prefill as the edited Text’s value until the first edit copies it in', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-bed-caption'));
    expect(state.shownText.value).toBe('Bed Temp:');

    state.editText({ text: 'Bed:' });

    expect(state.text.value.text).toBe('Bed:');
  });

  it('turns line breaks typed or pasted into a single-line Field into spaces', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-colour'));

    state.editText({ text: 'Translucent\nOcean\r\nBlue' });

    expect(state.text.value.text).toBe('Translucent Ocean Blue');
  });

  it('keeps line breaks in a Text the user added', () => {
    const state = onSpools();
    state.addText();

    state.editText({ text: 'A\nB' });

    expect(state.text.value.text).toBe('A\nB');
  });

  it('knows which Fields are single-line', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-material'));
    expect(state.singleLine.value).toBe(true);

    state.addText();
    expect(state.singleLine.value).toBe(false);
  });

  it('keeps line breaks in the multi-line *Text* Template Field', () => {
    const state = workbench();

    state.editText({ text: 'A\nB' });

    expect(state.text.value.text).toBe('A\nB');
  });
});

describe('WorkbenchState moving between Fields', () => {
  it('goes to the next Field in list order, skipping the cut Line, and starts typing in a Text', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-material'));
    const typing = state.typingRequest.value;

    state.nextField(1);

    expect(state.selected.value).toBe(idOf(state, 'left-colour'));
    expect(state.typingRequest.value).toBe(typing + 1);
  });

  it('goes back with -1', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-colour'));

    state.nextField(-1);

    expect(state.selected.value).toBe(idOf(state, 'left-material'));
  });

  it('puts the caret in a QR code’s Data field', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-material'));
    const request = state.qrDataRequest.value;

    state.nextField(-1);

    expect(state.selected.value).toBe(idOf(state, 'left-link'));
    expect(state.qrDataRequest.value).toBe(request + 1);
  });

  it('skips Image slots, which take no typing, so the keyboard stays in the chain', () => {
    const state = onSpools();
    state.select(idOf(state, 'left-colour-code'));

    state.nextField(1);

    expect(state.selected.value).toBe(idOf(state, 'right-link'));
  });

  it('goes from the last Field around to the first', () => {
    const state = onSpools();
    state.select(idOf(state, 'right-colour-code'));

    state.nextField(1);

    expect(state.selected.value).toBe(idOf(state, 'left-link'));
  });
});

describe('WorkbenchState opening a Draft made for another Media', () => {
  const spools = templateDesign(SPOOLS, SHIPPING, NEW_TAPE_LENGTH).elements;
  const filled = spools.map((element): DesignElement => (element.field?.key === 'left-material' ? { ...element, text: 'PLA' } as DesignElement : element));

  it('opens on the Draft’s Media until Last printed Media is known', () => {
    const state = workbench({ media: SHIPPING, elements: filled });

    expect(state.media.value).toBe(SHIPPING);
    expect(state.reloadChoice.value).toBeNull();
  });

  it('asks whether to continue when Last printed Media differs', async () => {
    const state = workbench({ media: SHIPPING, elements: filled }, { label: ADDRESS.id, latest: 'label' });

    await state.openOnLastPrintedMedia();

    expect(state.reloadChoice.value).toEqual({ draft: SHIPPING, current: ADDRESS });
    expect(state.media.value).toBe(SHIPPING);
  });

  it('stays on the Draft’s Media with its Design on Switch', async () => {
    const state = workbench({ media: SHIPPING, elements: filled }, { label: ADDRESS.id, latest: 'label' });
    await state.openOnLastPrintedMedia();

    state.continueDraft();

    expect(state.reloadChoice.value).toBeNull();
    expect(state.media.value).toBe(SHIPPING);
    expect(state.design.value.elements).toEqual(filled);
  });

  it('starts the *Text* Template on Last printed Media on Start new', async () => {
    const state = workbench({ media: SHIPPING, elements: filled }, { label: ADDRESS.id, latest: 'label' });
    await state.openOnLastPrintedMedia();

    state.startNew();

    expect(state.reloadChoice.value).toBeNull();
    expect(state.media.value).toBe(ADDRESS);
    expect(state.design.value).toEqual(freshDesign(ADDRESS));
    expect(state.canUndo.value).toBe(false);
  });

  it('does not ask when Last printed Media is the Draft’s', async () => {
    const state = workbench({ media: SHIPPING, elements: spools }, { label: SHIPPING.id, latest: 'label' });

    await state.openOnLastPrintedMedia();

    expect(state.reloadChoice.value).toBeNull();
  });

  it('does not ask about a Draft without content: it starts new on Last printed Media', async () => {
    const state = workbench({ media: SHIPPING, elements: spools }, { label: ADDRESS.id, latest: 'label' });

    await state.openOnLastPrintedMedia();

    expect(state.reloadChoice.value).toBeNull();
    expect(state.media.value).toBe(ADDRESS);
    expect(state.design.value).toEqual(freshDesign(ADDRESS));
  });

  it('does not ask once the user picked a Template while the device was answering', async () => {
    const state = workbench({ media: SHIPPING, elements: filled }, { label: ADDRESS.id, latest: 'label' });
    state.applyTemplate(templateById('text')!, SHIPPING);

    await state.openOnLastPrintedMedia();

    expect(state.reloadChoice.value).toBeNull();
    expect(state.templateApply.value).not.toBeNull();
  });

  it('drops the messages about the old label on Start new', async () => {
    const state = workbench({ media: SHIPPING, elements: filled }, { label: ADDRESS.id, latest: 'label' });
    await state.openOnLastPrintedMedia();
    state.rejectImage();

    state.startNew();

    expect(state.imageUnreadable.value).toBe(false);
  });

  it('lets a single Text follow Last printed Media without asking', async () => {
    const state = workbench({ media: TAPE, elements: [textTemplateText('e1', { ...NEW_TEXT_FORMAT, text: 'Keller' }, TAPE)] }, { label: ADDRESS.id, latest: 'label' });

    await state.openOnLastPrintedMedia();

    expect(state.reloadChoice.value).toBeNull();
    expect(state.media.value).toBe(ADDRESS);
    expect(state.text.value.text).toBe('Keller');
  });
});
