import type { LanguageCode } from '../i18n/languages.ts';
import type { LocalizedName } from './LocalizedName.ts';

/** A catalogue name in `language`, falling back to English. */
export function localized(name: LocalizedName, language: LanguageCode): string {
  return (language === 'en' ? undefined : name[language]) ?? name.en;
}
