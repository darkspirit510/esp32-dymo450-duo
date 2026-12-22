import type { Design } from '../design/Design.ts';
import type { Media } from '../media/Media.ts';
import { isLanguageCode, type LanguageCode } from '../i18n/languages.ts';
import { parseDraft, serializeDraft } from './draft.ts';
import type { RestoredDraft } from './RestoredDraft.ts';
import { SafeStorage } from './SafeStorage.ts';

const KEYS = { language: 'dymo.language', showRulers: 'dymo.showRulers', draft: 'dymo.draft' } as const;

/**
 * The Browser settings, per browser in localStorage: the UI language, Show rulers and the Draft.
 * Every access is wrapped, so blocked or empty storage gives the defaults.
 */
export class BrowserSettings {
  private readonly storage: SafeStorage;

  constructor(
    storage: () => Storage,
  ) {
    this.storage = new SafeStorage(storage);
  }

  /** The manual language choice, or `null` to follow `navigator.languages`. */
  language(): LanguageCode | null {
    const stored = this.storage.get(KEYS.language);
    return isLanguageCode(stored) ? stored : null;
  }

  setLanguage(language: LanguageCode): void {
    this.storage.set(KEYS.language, language);
  }

  /** Default on. */
  showRulers(): boolean {
    return this.storage.get(KEYS.showRulers) !== 'false';
  }

  setShowRulers(show: boolean): void {
    this.storage.set(KEYS.showRulers, String(show));
  }

  /** The saved Design and its Media, or `current`'s fresh Design when there is none. */
  draft(current: Media): RestoredDraft {
    return parseDraft(this.storage.get(KEYS.draft), current);
  }

  /** Saves the Design with the Media it is made for. */
  saveDraft(design: Design, media: Media): void {
    this.storage.set(KEYS.draft, serializeDraft(design, media));
  }
}
