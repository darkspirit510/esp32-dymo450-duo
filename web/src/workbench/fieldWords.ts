import type { FieldRef } from '../design/FieldRef.ts';
import type { Translator } from '../i18n/Translator.ts';
import { localized } from '../media/localized.ts';
import { templateField } from '../templates/catalogue.ts';

/** A Field's Hint and Example in the UI language, looked up every time they are drawn; `null` where there is none. */
export function fieldWords(field: FieldRef | undefined, t: Translator): { readonly hint: string | null; readonly example: string | null } {
  const entry = field === undefined ? undefined : templateField(field);
  return {
    hint: entry?.hint === undefined ? null : localized(entry.hint, t.language),
    example: entry?.example === undefined ? null : localized(entry.example, t.language),
  };
}
