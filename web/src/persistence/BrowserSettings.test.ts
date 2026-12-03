import { describe, expect, it } from 'vitest';
import type { Design } from '../design/Design.ts';
import { NEW_DESIGN } from '../design/newDesign.ts';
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

function withDraft(draft: unknown): BrowserSettings {
  return new BrowserSettings(memoryStorage({ [DRAFT_KEY]: JSON.stringify(draft) }));
}

const SAVED: Design = {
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
  image: null,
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
  it('is the new Design when nothing is stored', () => {
    expect(new BrowserSettings(memoryStorage()).draft()).toEqual(NEW_DESIGN);
  });

  it('restores a saved Draft', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(SAVED);

    expect(new BrowserSettings(storage).draft()).toEqual(SAVED);
  });

  it('never keeps the Image: a reload starts without it', () => {
    const storage = memoryStorage();
    const image = { source: { width: 1, height: 1, data: new Uint8ClampedArray(4) }, side: 'right', heightMm: 9, photo: true } as const;
    new BrowserSettings(storage).saveDraft({ ...SAVED, image });

    expect(storage().getItem(DRAFT_KEY)).not.toContain('image');
    expect(new BrowserSettings(storage).draft()).toEqual(SAVED);
  });

  it('is discarded when the JSON is bad', () => {
    const settings = new BrowserSettings(memoryStorage({ [DRAFT_KEY]: '{"version":1,"text":' }));

    expect(settings.draft()).toEqual(NEW_DESIGN);
  });

  it('is discarded when its version is unknown', () => {
    expect(withDraft({ ...SAVED, version: 2 }).draft()).toEqual(NEW_DESIGN);
    expect(withDraft({ ...SAVED }).draft()).toEqual(NEW_DESIGN);
    expect(withDraft([1, 2]).draft()).toEqual(NEW_DESIGN);
  });

  it('replaces each field no longer valid with its own default and keeps the rest', () => {
    const draft = withDraft({
      ...SAVED,
      version: 1,
      font: 'Comic Sans',
      sizePt: 13,
      fit: 'stretch',
      bold: 'yes',
    }).draft();

    expect(draft).toEqual({ ...SAVED, font: 'Arimo', sizePt: 12, fit: 'fit', bold: false });
  });

  it('checks the tape length mode and fixed value separately', () => {
    expect(withDraft({ ...SAVED, version: 1, tapeLength: { mode: 'manual', fixedCm: 7.5 } }).draft().tapeLength).toEqual({
      mode: 'auto',
      fixedCm: 7.5,
    });
    expect(withDraft({ ...SAVED, version: 1, tapeLength: { mode: 'fixed', fixedCm: 'long' } }).draft().tapeLength).toEqual({
      mode: 'fixed',
      fixedCm: 4,
    });
    expect(withDraft({ ...SAVED, version: 1, tapeLength: null }).draft().tapeLength).toEqual(NEW_DESIGN.tapeLength);
  });

  it('keeps an empty text but drops a text that is not a string', () => {
    expect(withDraft({ ...SAVED, version: 1, text: '' }).draft().text).toBe('');
    expect(withDraft({ ...SAVED, version: 1, text: 42 }).draft().text).toBe('');
  });

  it('stores neither Media nor Tape type', () => {
    const storage = memoryStorage();
    new BrowserSettings(storage).saveDraft(SAVED);

    const stored = JSON.parse(storage().getItem(DRAFT_KEY) ?? 'null') as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(
      ['version', 'text', 'font', 'bold', 'italic', 'underline', 'sizePt', 'fit', 'horizontalAlign', 'verticalAlign', 'tapeLength'].sort(),
    );
  });
});

describe('blocked storage', () => {
  it('falls back to the defaults and never throws', () => {
    const settings = new BrowserSettings(memoryStorage({}, true));

    expect(() => {
      settings.setLanguage('de');
      settings.setShowRulers(false);
      settings.saveDraft(SAVED);
    }).not.toThrow();
    expect(settings.language()).toBeNull();
    expect(settings.showRulers()).toBe(true);
    expect(settings.draft()).toEqual(NEW_DESIGN);
  });
});
