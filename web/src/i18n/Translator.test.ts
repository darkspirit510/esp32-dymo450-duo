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

describe('Element designer wording', () => {
  const english = new Translator('en', en);
  const german = new Translator('de', de);

  it.each([
    ['text-clipped', 'Text is clipped', 'Text abgeschnitten'],
    ['small-text', 'Text is too small', 'Schrift zu klein'],
    ['outside', 'Element is outside the printable area', 'Element außerhalb des Druckbereichs'],
    ['tape-maximum', 'Tape is at its maximum length', 'Band auf Maximallänge'],
  ] as const)('names the %s chip', (kind, inEnglish, inGerman) => {
    expect(english.t(`warning.${kind}`)).toBe(inEnglish);
    expect(german.t(`warning.${kind}`)).toBe(inGerman);
  });

  it('explains the new chips', () => {
    expect(english.t('warning.text-clipped.detail')).toBe("Part of the text doesn't fit its box and will not be printed.");
    expect(german.t('warning.text-clipped.detail')).toBe('Ein Teil des Textes passt nicht in seinen Rahmen und wird nicht gedruckt.');
    expect(english.t('warning.outside.detail')).toBe('Part of it lies outside the printable area and will not be printed.');
    expect(german.t('warning.outside.detail')).toBe('Ein Teil liegt außerhalb des Druckbereichs und wird nicht gedruckt.');
  });

  it('counts several Elements on one chip', () => {
    expect(english.t('warning.count', { chip: 'Text is clipped', count: 2 })).toBe('Text is clipped (2)');
    expect(german.t('warning.count', { chip: 'Text abgeschnitten', count: 3 })).toBe('Text abgeschnitten (3)');
  });

  it('says there is nothing to print', () => {
    expect(english.t('footer.empty')).toBe('Nothing to print: fill in the label or add something');
    expect(german.t('footer.empty')).toBe('Nichts zu drucken: Etikett ausfüllen oder etwas hinzufügen');
  });

  it('has retired "Image is clipped"', () => {
    expect(Object.keys(en)).not.toContain('warning.image-clipped');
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
