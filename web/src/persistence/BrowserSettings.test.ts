import { describe, expect, it } from 'vitest';
import type { Design } from '../design/Design.ts';
import type { TextElement } from '../design/TextElement.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import { freshDesign, NEW_TAPE_LENGTH } from '../design/newDesign.ts';
import { Picture } from '../design/Picture.ts';
import { mediaById } from '../media/catalogue.ts';
import { templateById, templateDesign } from '../templates/catalogue.ts';
import { BrowserSettings } from './BrowserSettings.ts';

/** A localStorage stand-in; `blocked` makes every access throw, as in a locked-down private window. */
function memoryStorage(initial: Record<string, string> = {}, blocked = false): () => Storage {
  const items = new Map(Object.entries(initial));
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
  return () => {
    if (blocked) {
      throw new DOMException('denied', 'SecurityError');
    }
    return storage;
  };
}

const DRAFT_KEY = 'dymo.draft';
const PAPER = mediaById('paper-28x89');
const TAPE = mediaById('tape-12');

function withDraft(draft: unknown): BrowserSettings {
  return new BrowserSettings(memoryStorage({ [DRAFT_KEY]: JSON.stringify(draft) }));
}

const TEXT: TextElement = {
  id: 'name',
  kind: 'text',
  box: { x: 8.5, y: 2.5, w: 76.3, h: 7.5 },
  locked: true,
  field: { template: 'paper-28x89-address', key: 'name' },
  text: 'Shelf A\nBox 3',
  font: 'Archivo Narrow',
  bold: true,
  italic: false,
  underline: true,
  sizePt: 24,
  fit: 'none',
  horizontalAlign: 'left',
  verticalAlign: 'top',
  invert: true,
  autoWidth: false,
};

/** A Design with one Element of every kind, as no Template has yet. */
const SAVED: Design = {
  elements: [
    TEXT,
    { id: 'logo', kind: 'image', box: { x: 1, y: 2, w: 20, h: 10 }, locked: false, photo: true },
    { id: 'cut', kind: 'line', box: { x: 50.5, y: 0, w: 0.5, h: 28 }, locked: true, orientation: 'vertical', style: 'dotted' },
    { id: 'link', kind: 'barcode', box: { x: 60, y: 3, w: 20, h: 20 }, locked: false, symbology: 'qr', data: 'https://example.com', options: { errorCorrection: 'Q' } },
  ],
  tapeLength: { mode: 'fixed', fixedCm: 7.5 },
};

/** A stored v2 Draft on 28 × 89 mm paper with these Elements. */
function v2(elements: unknown, extra: Record<string, unknown> = {}): BrowserSettings {
  return withDraft({ version: 2, media: 'paper-28x89', tapeLength: SAVED.tapeLength, elements, ...extra });
}

/** The catalogue values of Address › Name, without its content: what a Draft stores beside the Field as its base. */
const ADDRESS_NAME_BASE = {
  box: { x: 8.5, y: 2.5, w: 76.3, h: 7.5 },
  locked: true,
  font: 'Arimo',
  bold: true,
  italic: false,
  underline: false,
  sizePt: 14,
  fit: 'shrink-to-fit',
  horizontalAlign: 'left',
  verticalAlign: 'middle',
  invert: false,
  autoWidth: false,
};

/** What a v1 app stored for one Design. */
const V1 = {
  version: 1,
  text: 'Shelf A\nBox 3',
  font: 'Archivo Narrow',
  bold: true,
  italic: false,
  underline: true,
  sizePt: 24,
  fit: 'none',
  horizontalAlign: 'left',
  verticalAlign: 'top',
  tapeLength: { mode: 'fixed', fixedCm: 7.5 },
};

describe('UI language and rulers', () => {
  it('has no stored language and shows rulers on a first visit', () => {
    const settings = new BrowserSettings(memoryStorage());

    expect(settings.language()).toBeNull();
    expect(settings.showRulers()).toBe(true);
  });

  it('remembers a manual language choice and the rulers setting', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).setLanguage('de');
    new BrowserSettings(storage).setShowRulers(false);

    expect(new BrowserSettings(storage).language()).toBe('de');
    expect(new BrowserSettings(storage).showRulers()).toBe(false);
  });

  it('ignores a stored language this build does not speak', () => {
    expect(new BrowserSettings(memoryStorage({ 'dymo.language': 'fr' })).language()).toBeNull();
  });
});

describe('Draft', () => {
  it("is the current Media's fresh Design when nothing is stored", () => {
    expect(new BrowserSettings(memoryStorage()).draft(TAPE)).toEqual({ mediaId: 'tape-12', design: freshDesign(TAPE) });
  });

  it('restores the Elements in order, the tape length and the Media it was made for', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(SAVED, PAPER);

    expect(new BrowserSettings(storage).draft(TAPE)).toEqual({ mediaId: 'paper-28x89', design: SAVED });
  });

  it("is stored as version 2 with the Media id, the tape length and the Elements, each Field with its catalogue base, and nothing else", () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(SAVED, PAPER);

    const stored = JSON.parse(storage().getItem(DRAFT_KEY) ?? 'null') as Record<string, unknown>;
    const [text, ...others] = SAVED.elements;
    expect(stored).toEqual({ version: 2, media: 'paper-28x89', tapeLength: SAVED.tapeLength, elements: [{ ...text, base: ADDRESS_NAME_BASE }, ...others] });
  });

  it('never stores a picture: an Image is kept as an empty slot with its box and Photo', () => {
    const storage = memoryStorage();
    const picture = new Picture({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
    const filled = { ...SAVED, elements: SAVED.elements.map((element) => (element.kind === 'image' ? { ...element, picture } : element)) };
    new BrowserSettings(storage).saveDraft(filled, PAPER);

    expect(storage().getItem(DRAFT_KEY)).not.toContain('picture');
    expect(new BrowserSettings(storage).draft(PAPER).design).toEqual(SAVED);
  });

  it('keeps the frame-following box of the Text Template', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(freshDesign(PAPER), PAPER);

    expect(new BrowserSettings(storage).draft(PAPER).design).toEqual(freshDesign(PAPER));
  });

  it('keeps an untouched prefill as `text: null`, so it is drawn from the catalogue in the UI language', () => {
    const untouched = { ...TEXT, text: null, field: { template: 'paper-54x101-filament-spools', key: 'left-nozzle-caption' } };

    expect(v2([untouched]).draft(TAPE).design.elements).toEqual([untouched]);
  });

  it('keeps an empty Design', () => {
    expect(v2([]).draft(TAPE).design).toEqual({ ...SAVED, elements: [] });
  });

  it.each([
    ['bad JSON', '{"version":2,"elements":'],
    ['an unknown version', JSON.stringify({ version: 3, media: 'paper-28x89', elements: [] })],
    ['no version', JSON.stringify({ media: 'paper-28x89', elements: [] })],
    ['elements that are no list', JSON.stringify({ version: 2, media: 'paper-28x89', elements: { 0: TEXT } })],
    ['no object', '[1,2]'],
  ])('is a fresh Design after %s', (_, json) => {
    expect(new BrowserSettings(memoryStorage({ [DRAFT_KEY]: json })).draft(TAPE)).toEqual({ mediaId: 'tape-12', design: freshDesign(TAPE) });
  });

  it.each([
    ['an unknown kind', { ...TEXT, kind: 'arrow' }],
    ['an unknown symbology', { ...SAVED.elements[3], symbology: 'ean13' }],
    ['a box with a side of 0', { ...TEXT, box: { x: 1, y: 1, w: 0, h: 5 } }],
    ['a box with a negative side', { ...TEXT, box: { x: 1, y: 1, w: 5, h: -1 } }],
    ['a box that is not four finite numbers', { ...TEXT, box: { x: 1, y: '1', w: 5, h: 5 } }],
    ['a box missing a number', { ...TEXT, box: { x: 1, w: 5, h: 5 } }],
    ['a frame-following box on an Image', { ...SAVED.elements[1], box: null }],
    ['no object', 'text'],
  ])('drops only an Element with %s', (_, damaged) => {
    expect(v2([damaged, ...SAVED.elements]).draft(TAPE).design.elements).toEqual(SAVED.elements);
  });

  it('keeps a box outside the Printable area', () => {
    const outside = { ...TEXT, box: { x: -10, y: 50, w: 200, h: 3 } };

    expect(v2([outside]).draft(TAPE).design.elements).toEqual([outside]);
  });

  it('replaces each bad Text field with its default and keeps the rest', () => {
    const damaged = { ...TEXT, font: 'Comic Sans', sizePt: 13, fit: 'stretch', bold: 'yes', text: 42, invert: 1, autoWidth: null, locked: 'no' };

    expect(v2([damaged]).draft(TAPE).design.elements).toEqual([
      { ...TEXT, font: 'Arimo', sizePt: 12, fit: 'fit', bold: false, text: '', invert: false, autoWidth: false, locked: false },
    ]);
  });

  it('replaces bad Image, Line and QR code fields with their defaults', () => {
    const [, image, line, barcode] = SAVED.elements;

    expect(
      v2([
        { ...image, photo: 'yes' },
        { ...line, style: 'wavy', orientation: 'diagonal' },
        { ...barcode, data: null, options: { errorCorrection: 'X' } },
        { ...barcode, id: 'other', options: null },
      ]).draft(TAPE).design.elements,
    ).toEqual([
      { ...image, photo: false },
      { ...line, style: 'solid', orientation: 'horizontal' },
      { ...barcode, data: '', options: { errorCorrection: 'M' } },
      { ...barcode, id: 'other', options: { errorCorrection: 'M' } },
    ]);
  });

  it('squares a QR code box to its shorter side, from its top-left corner', () => {
    const barcode = SAVED.elements[3]!;

    expect(v2([{ ...barcode, box: { x: 60, y: 3, w: 30, h: 20 } }]).draft(TAPE).design.elements).toEqual([{ ...barcode, box: { x: 60, y: 3, w: 20, h: 20 } }]);
  });

  it('drops a field reference that is not a Template id and key, and keeps one to a Template that no longer exists', () => {
    const gone = { ...TEXT, field: { template: 'dropped-template', key: 'name' } };
    const bad = { ...TEXT, id: 'other', field: { template: 'x' } };
    const { field: _field, ...withoutField } = TEXT;

    expect(v2([gone, bad]).draft(TAPE).design.elements).toEqual([gone, { ...withoutField, id: 'other' }]);
  });

  it('gives missing and duplicate ids new ones, keeping the first of each', () => {
    const elements = v2([
      { ...TEXT, id: 'e1' },
      { ...TEXT, id: undefined },
      { ...TEXT, id: 'e1' },
      { ...TEXT, id: 7 },
      { ...TEXT, id: 'e2' },
    ])
      .draft(TAPE)
      .design.elements.map((element) => element.id);

    expect(elements).toEqual(['e1', 'e3', 'e4', 'e5', 'e2']);
  });

  it('checks the tape length mode and fixed value separately', () => {
    expect(v2([], { tapeLength: { mode: 'manual', fixedCm: 7.5 } }).draft(TAPE).design.tapeLength).toEqual({ mode: 'auto', fixedCm: 7.5 });
    expect(v2([], { tapeLength: { mode: 'fixed', fixedCm: 'long' } }).draft(TAPE).design.tapeLength).toEqual({ mode: 'fixed', fixedCm: 4 });
    expect(v2([], { tapeLength: null }).draft(TAPE).design.tapeLength).toEqual({ mode: 'auto', fixedCm: 4 });
  });

  it('resets a Draft of several Elements whose Media is no longer in the catalogue', () => {
    expect(v2(SAVED.elements, { media: 'paper-99x99' }).draft(TAPE)).toEqual({ mediaId: 'tape-12', design: freshDesign(TAPE) });
  });

  it('lets a single-Text Draft whose Media is no longer in the catalogue follow the current Media', () => {
    expect(v2([TEXT], { media: 'paper-99x99' }).draft(TAPE)).toEqual({
      mediaId: 'tape-12',
      design: { tapeLength: SAVED.tapeLength, elements: [{ ...TEXT, box: null, locked: false, autoWidth: true, field: { template: 'text', key: 'text' } }] },
    });
  });
});

describe('a Draft made from a Template', () => {
  const SHIPPING = mediaById('paper-54x101');
  const SPOOLS = templateDesign(templateById('paper-54x101-filament-spools')!, SHIPPING, NEW_TAPE_LENGTH);

  /** The spool Template's Element for `key`, as the catalogue seeds it today. */
  function seeded(key: string): DesignElement {
    return SPOOLS.elements.find((element) => element.field?.key === key)!;
  }

  /** The catalogue values of `element` as an older app saw them: everything but its id, kind, Field and content. */
  function baseOf(element: DesignElement): Record<string, unknown> {
    const { id: _id, kind: _kind, field: _field, ...rest } = element as DesignElement & { text?: unknown; data?: unknown };
    const { text: _text, data: _data, ...base } = rest;
    return base;
  }

  /** A stored v2 Draft on Shipping 54 × 101 whose Elements each carry `base`. */
  function spoolDraft(elements: readonly (DesignElement & { base?: unknown })[]): BrowserSettings {
    return withDraft({ version: 2, media: 'paper-54x101', tapeLength: NEW_TAPE_LENGTH, elements });
  }

  /** Right › Material as the catalogue drew it before: 50.5 mm along and centred. */
  const OLD_MATERIAL = { ...seeded('right-material'), box: { x: 56.5, y: 13.5, w: 23.5, h: 7 }, horizontalAlign: 'center', text: 'PETG' } as DesignElement;

  it('takes the catalogue box and formatting wherever the Field still has its old catalogue values, keeping its text', () => {
    const restored = spoolDraft([{ ...OLD_MATERIAL, base: baseOf(OLD_MATERIAL) }]).draft(SHIPPING).design.elements;

    expect(restored).toEqual([{ ...seeded('right-material'), text: 'PETG' }]);
  });

  it('keeps what the user changed and moves the rest', () => {
    const changed = { ...OLD_MATERIAL, sizePt: 10, bold: false } as DesignElement;

    const restored = spoolDraft([{ ...changed, base: baseOf(OLD_MATERIAL) }]).draft(SHIPPING).design.elements;

    expect(restored).toEqual([{ ...seeded('right-material'), text: 'PETG', sizePt: 10, bold: false }]);
  });

  it('keeps the box and lock of an unlocked, moved Field', () => {
    const moved = { ...OLD_MATERIAL, locked: false, box: { x: 70, y: 40, w: 23.5, h: 7 } } as DesignElement;

    const restored = spoolDraft([{ ...moved, base: baseOf(OLD_MATERIAL) }]).draft(SHIPPING).design.elements;

    expect(restored).toEqual([{ ...seeded('right-material'), text: 'PETG', locked: false, box: { x: 70, y: 40, w: 23.5, h: 7 } }]);
  });

  it("keeps a QR code's data and an untouched prefill while they move", () => {
    const link = { ...seeded('right-link'), box: { x: 80, y: 2.5, w: 20, h: 20 }, data: 'https://example.com/petg' } as DesignElement;
    const caption = { ...seeded('right-nozzle-caption'), box: { x: 56.5, y: 30, w: 20, h: 5.5 } } as DesignElement;

    const restored = spoolDraft([
      { ...link, base: baseOf(link) },
      { ...caption, base: baseOf(caption) },
    ]).draft(SHIPPING).design.elements;

    expect(restored).toEqual([{ ...seeded('right-link'), data: 'https://example.com/petg' }, seeded('right-nozzle-caption')]);
  });

  it('keeps a Field stored without a base, as older apps saved it', () => {
    expect(spoolDraft([OLD_MATERIAL]).draft(SHIPPING).design.elements).toEqual([OLD_MATERIAL]);
  });

  it("keeps a Field stored on a Media other than its Template's", () => {
    const elsewhere = withDraft({ version: 2, media: 'paper-28x89', tapeLength: NEW_TAPE_LENGTH, elements: [{ ...OLD_MATERIAL, base: baseOf(OLD_MATERIAL) }] });

    expect(elsewhere.draft(SHIPPING).design.elements).toEqual([OLD_MATERIAL]);
  });

  it.each([
    ['no object', 'centre'],
    ['other values', { box: { x: 0, y: 0, w: 1, h: 1 }, horizontalAlign: 'right', sizePt: '14' }],
  ])('keeps a Field as stored when its base is %s', (_, base) => {
    expect(spoolDraft([{ ...OLD_MATERIAL, base }]).draft(SHIPPING).design.elements).toEqual([OLD_MATERIAL]);
  });

  it('stores no base for the Text Template, so its formatting never follows the catalogue', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(freshDesign(PAPER), PAPER);

    expect(storage().getItem(DRAFT_KEY)).not.toContain('base');
  });
});

describe('a v1 Draft', () => {
  it('becomes the Text Template with its text, formatting and tape length, on the current Media', () => {
    expect(withDraft(V1).draft(PAPER)).toEqual({
      mediaId: 'paper-28x89',
      design: {
        elements: [
          {
            id: 'e1',
            kind: 'text',
            box: null,
            locked: true,
            field: { template: 'text', key: 'text' },
            text: 'Shelf A\nBox 3',
            font: 'Archivo Narrow',
            bold: true,
            italic: false,
            underline: true,
            sizePt: 24,
            fit: 'none',
            horizontalAlign: 'left',
            verticalAlign: 'top',
            invert: false,
            autoWidth: false,
          },
        ],
        tapeLength: { mode: 'fixed', fixedCm: 7.5 },
      },
    });
  });

  it("takes tape's lock and auto width on tape", () => {
    expect(withDraft(V1).draft(TAPE).design.elements[0]).toMatchObject({ box: null, locked: false, autoWidth: true });
  });

  it('replaces each field no longer valid with its own default and keeps the rest', () => {
    const [text] = withDraft({ ...V1, font: 'Comic Sans', sizePt: 13, fit: 'stretch', bold: 'yes', text: 42 }).draft(PAPER).design.elements;

    expect(text).toMatchObject({ font: 'Arimo', sizePt: 12, fit: 'fit', bold: false, text: '', italic: false, underline: true });
  });

  it('keeps an empty text', () => {
    expect(withDraft({ ...V1, text: '' }).draft(PAPER).design.elements[0]).toMatchObject({ text: '' });
  });

  it('checks the tape length as v1 did', () => {
    expect(withDraft({ ...V1, tapeLength: { mode: 'fixed', fixedCm: 'long' } }).draft(TAPE).design.tapeLength).toEqual({ mode: 'fixed', fixedCm: 4 });
    expect(withDraft({ ...V1, tapeLength: null }).draft(TAPE).design.tapeLength).toEqual({ mode: 'auto', fixedCm: 4 });
  });

  it('fills a missing field from the New Design defaults', () => {
    expect(withDraft({ version: 1 }).draft(TAPE).design).toEqual(freshDesign(TAPE));
  });
});

describe('blocked storage', () => {
  it('falls back to the defaults and never throws', () => {
    const settings = new BrowserSettings(memoryStorage({}, true));

    expect(() => {
      settings.setLanguage('de');
      settings.setShowRulers(false);
      settings.saveDraft(SAVED, PAPER);
    }).not.toThrow();
    expect(settings.language()).toBeNull();
    expect(settings.showRulers()).toBe(true);
    expect(settings.draft(PAPER)).toEqual({ mediaId: 'paper-28x89', design: freshDesign(PAPER) });
  });
});
