import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { en } from './en.ts';
import { Translator } from './Translator.ts';

/** The UI language's `Translator`, provided by `App`. */
export const I18nContext = createContext<Translator>(new Translator('en', en));

export function useI18n(): Translator {
  return useContext(I18nContext);
}
