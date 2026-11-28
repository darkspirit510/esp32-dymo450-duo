import { de } from './de.ts';
import { en } from './en.ts';
import type { Messages } from './Messages.ts';

/**
 * The UI languages, each under its own name. Adding one: copy `en.ts`, translate it, add a line
 * here, and add the language to each Media and Tape type `name` in the catalogue.
 */
export const LANGUAGES = [
  { code: 'en', name: 'English', messages: en },
  { code: 'de', name: 'Deutsch', messages: de },
] as const satisfies readonly { code: string; name: string; messages: Messages }[];

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export function isLanguageCode(value: unknown): value is LanguageCode {
  return LANGUAGES.some((language) => language.code === value);
}

export function messagesOf(code: LanguageCode): Messages {
  return LANGUAGES.find((language) => language.code === code)?.messages ?? en;
}

/** The first `navigator.languages` entry this build speaks, by its primary subtag; else English. */
export function pickLanguage(preferred: readonly string[]): LanguageCode {
  for (const tag of preferred) {
    const primary = tag.toLowerCase().split('-')[0];
    if (isLanguageCode(primary)) {
      return primary;
    }
  }
  return 'en';
}
