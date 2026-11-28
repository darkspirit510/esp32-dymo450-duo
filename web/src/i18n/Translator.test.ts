import { describe, expect, it } from 'vitest';
import { de } from './de.ts';
import { en } from './en.ts';
import { pickLanguage } from './languages.ts';
import { Translator } from './Translator.ts';

describe('Translator', () => {
  it('looks up a plain message', () => {
    expect(new Translator('en', en).t('settings.title')).toBe('Settings');
    expect(new Translator('de', de).t('settings.title')).toBe('Einstellungen');
  });

  it('fills {name} placeholders, formatting numbers in the UI language', () => {
    const english = new Translator('en', en);
    const german = new Translator('de', de);

    expect(english.t('canvas.size', { across: 12, along: english.number(40, 2) })).toBe('12 × 40.00 mm');
    expect(german.t('canvas.size', { across: 12, along: german.number(40, 2) })).toBe('12 × 40,00 mm');
  });

  it('picks the plural form with Intl.PluralRules', () => {
    const english = new Translator('en', en);
    const german = new Translator('de', de);

    expect(english.t('footer.summary', { count: 1 })).toBe('1 label will be printed.');
    expect(english.t('footer.summary', { count: 5 })).toBe('5 labels will be printed.');
    expect(german.t('footer.summary', { count: 1 })).toBe('1 Etikett wird gedruckt.');
    expect(german.t('footer.summary', { count: 12 })).toBe('12 Etiketten werden gedruckt.');
  });

  it('formats numbers with Intl.NumberFormat', () => {
    expect(new Translator('en', en).number(1234.5, 2)).toBe('1,234.50');
    expect(new Translator('de', de).number(1234.5, 2)).toBe('1.234,50');
  });

  it('translates API codes, never showing an unknown one raw', () => {
    const english = new Translator('en', en);

    expect(english.code('no-cassette')).toBe('No tape cassette');
    expect(new Translator('de', de).code('busy')).toBe('Drucker beschäftigt');
    expect(english.code('some-new-code')).toBe('Something went wrong');
    // UI keys are not API codes.
    expect(english.code('footer.print')).toBe('Something went wrong');
  });
});

describe('pickLanguage', () => {
  it('takes the first supported entry of navigator.languages', () => {
    expect(pickLanguage(['fr-FR', 'de-AT', 'en-US'])).toBe('de');
    expect(pickLanguage(['en-GB', 'de'])).toBe('en');
  });

  it('falls back to English', () => {
    expect(pickLanguage(['fr', 'it'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });
});
