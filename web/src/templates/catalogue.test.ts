import { describe, expect, it } from 'vitest';
import type { DesignElement } from '../design/DesignElement.ts';
import { NEW_TAPE_LENGTH, freshDesign } from '../design/newDesign.ts';
import { MEDIA, mediaById } from '../media/catalogue.ts';
import { fieldText, templateById, templateDesign, templateField, templatesFor, TEMPLATES } from './catalogue.ts';

const SHIPPING = mediaById('paper-54x101');
const SPOOLS = 'paper-54x101-filament-spools';
const SHIPPING_LABEL = 'paper-54x101-shipping-label';
const LARGE_SHIPPING_LABEL = 'paper-59x102-shipping-label';

describe('Template catalogue', () => {
  it('starts with Text, the only Template not bound to a Media, under stable slugs', () => {
    expect(TEMPLATES.map((template) => [template.id, template.media])).toEqual([
      ['text', null],
      [SPOOLS, 'paper-54x101'],
      [SHIPPING_LABEL, 'paper-54x101'],
      [LARGE_SHIPPING_LABEL, 'paper-59x102'],
    ]);
  });

  it('binds every other Template to one Media of the catalogue', () => {
    const ids = new Set<string>(MEDIA.map((media) => media.id));

    expect(TEMPLATES.filter((template) => template.media !== null).every((template) => ids.has(template.media!))).toBe(true);
  });

  it('names each Template in English and German', () => {
    expect(templateById(SPOOLS)?.name).toEqual({ en: 'Filament spools (2 per label)', de: 'Filamentspulen (2 pro Etikett)' });
    expect(templateById('text')?.name).toEqual({ en: 'Text', de: 'Text' });
  });

  it('gives each Template unique Field keys', () => {
    for (const template of TEMPLATES) {
      const keys = template.fields.map((field) => field.key);
      expect(new Set(keys).size, template.id).toBe(keys.length);
    }
  });

  it('knows no Template by an unknown id', () => {
    expect(templateById('gone')).toBeUndefined();
  });
});

describe('templatesFor', () => {
  it('offers Text first, then the Media’s own Templates', () => {
    expect(templatesFor(SHIPPING).map((template) => template.id)).toEqual(['text', SPOOLS, SHIPPING_LABEL]);
    expect(templatesFor(mediaById('paper-59x102')).map((template) => template.id)).toEqual(['text', LARGE_SHIPPING_LABEL]);
  });

  it('offers only Text where a Media has no Template of its own', () => {
    expect(templatesFor(mediaById('paper-28x89')).map((template) => template.id)).toEqual(['text']);
  });

  it('offers only Text on tape', () => {
    expect(templatesFor(mediaById('tape-12')).map((template) => template.id)).toEqual(['text']);
  });
});

describe('templateField', () => {
  it('looks up a Field’s Hint, Example, single-line and floor by its Template and key', () => {
    expect(templateField({ template: SPOOLS, key: 'left-material' })).toMatchObject({
      hint: { en: 'Material', de: 'Material' },
      example: { en: 'PLA', de: 'PLA' },
      singleLine: true,
      minSizePt: 5.5,
    });
  });

  it('knows the *Text* Template’s Field', () => {
    expect(templateField({ template: 'text', key: 'text' })).toMatchObject({
      hint: { en: 'Text', de: 'Text' },
      example: { en: 'Type here', de: 'Hier tippen' },
      singleLine: false,
    });
  });

  it('finds nothing for a Template or key that no longer exists', () => {
    expect(templateField({ template: 'gone', key: 'text' })).toBeUndefined();
    expect(templateField({ template: SPOOLS, key: 'gone' })).toBeUndefined();
  });
});

describe('templateDesign', () => {
  it('is the Media’s fresh Design for the *Text* Template', () => {
    expect(templateDesign(templateById('text')!, SHIPPING, NEW_TAPE_LENGTH)).toEqual(freshDesign(SHIPPING));
  });

  it('seeds each Field as a Locked Element with its Template and key, in catalogue order, ids e1…', () => {
    const design = templateDesign(templateById(SPOOLS)!, SHIPPING, NEW_TAPE_LENGTH);

    expect(design.elements.map((element) => element.id)).toEqual(design.elements.map((_, i) => `e${i + 1}`));
    expect(design.elements.every((element) => element.locked && element.field?.template === SPOOLS)).toBe(true);
    expect(design.elements.map((element) => element.field?.key)).toEqual(templateById(SPOOLS)!.fields.map((field) => field.key));
  });

  it('stores an untouched prefill as `text: null` and leaves other Text Fields empty', () => {
    const design = templateDesign(templateById(SPOOLS)!, SHIPPING, NEW_TAPE_LENGTH);

    expect(byKey(design.elements, 'left-captions')).toMatchObject({ kind: 'text', text: null });
    expect(byKey(design.elements, 'left-material')).toMatchObject({ kind: 'text', text: '' });
  });
});

describe('Filament spools (2 per label)', () => {
  const design = templateDesign(templateById(SPOOLS)!, SHIPPING, NEW_TAPE_LENGTH);

  it('cuts the label with a vertical dotted Line at 50.5 mm across the printable height', () => {
    expect(byKey(design.elements, 'cut')).toMatchObject({
      kind: 'line',
      orientation: 'vertical',
      style: 'dotted',
      box: { x: 50.25, y: 1.5, w: 0.5, h: 51.5 },
    });
  });

  it.each([
    ['logo', 'image', { x: 6, y: 2.5, w: 23.5, h: 10 }],
    ['link', 'barcode', { x: 29.5, y: 2.5, w: 20, h: 20 }],
    ['material', 'text', { x: 6, y: 13.5, w: 23.5, h: 7 }],
    ['colour', 'text', { x: 6, y: 23, w: 42.5, h: 6 }],
    ['captions', 'text', { x: 6, y: 30, w: 20, h: 22 }],
    ['nozzle', 'text', { x: 26, y: 30, w: 22.5, h: 5.5 }],
    ['bed', 'text', { x: 26, y: 35.5, w: 22.5, h: 5.5 }],
    ['drying', 'text', { x: 26, y: 41, w: 22.5, h: 5.5 }],
    ['colour-code', 'text', { x: 26, y: 46.5, w: 22.5, h: 5.5 }],
  ] as const)('puts %s at its box in the left half and 50.5 mm further in the right', (key, kind, box) => {
    const left = byKey(design.elements, `left-${key}`);
    const right = byKey(design.elements, `right-${key}`);

    expect(left.kind).toBe(kind);
    expect(left.box).toEqual(box);
    expect(right.box).toEqual({ ...box, x: box.x + 50.5 });
  });

  it('draws Material 14 pt bold, inverted and centred, shrinking to fit down to 5.5 pt', () => {
    expect(byKey(design.elements, 'left-material')).toMatchObject({
      sizePt: 14,
      bold: true,
      invert: true,
      fit: 'shrink-to-fit',
      horizontalAlign: 'center',
      verticalAlign: 'middle',
    });
    expect(templateField({ template: SPOOLS, key: 'left-material' })?.minSizePt).toBe(5.5);
  });

  it('draws Colour 12 pt bold, left and middle', () => {
    expect(byKey(design.elements, 'right-colour')).toMatchObject({ sizePt: 12, bold: true, invert: false, fit: 'shrink-to-fit', horizontalAlign: 'left', verticalAlign: 'middle' });
  });

  it('prefills the 8 pt captions in English and German', () => {
    expect(byKey(design.elements, 'left-captions')).toMatchObject({ sizePt: 8, fit: 'none', horizontalAlign: 'left' });
    expect(templateField({ template: SPOOLS, key: 'left-captions' })?.prefill).toEqual({
      en: 'Nozzle:\nBed Temp:\nDrying:\nRGB:',
      de: 'Düse:\nDruckbett:\nTrocknung:\nRGB:',
    });
  });

  it('right-aligns the four 8 pt single-line values', () => {
    for (const key of ['nozzle', 'bed', 'drying', 'colour-code']) {
      expect(byKey(design.elements, `left-${key}`)).toMatchObject({ sizePt: 8, fit: 'shrink-to-fit', horizontalAlign: 'right', verticalAlign: 'middle' });
      expect(templateField({ template: SPOOLS, key: `left-${key}` })).toMatchObject({ singleLine: true, minSizePt: 5.5 });
    }
  });

  it('words every Hint and Example as the spec does', () => {
    const words = (key: string) => {
      const field = templateField({ template: SPOOLS, key })!;
      return [field.hint?.en, field.example?.en, field.hint?.de, field.example?.de];
    };

    expect(words('right-logo')).toEqual(['Brand logo', undefined, 'Markenlogo', undefined]);
    expect(words('right-link')).toEqual(['Link', 'https://example.com', 'Link', 'https://example.com']);
    expect(words('right-colour')).toEqual(['Colour', 'Red', 'Farbe', 'Rot']);
    expect(words('right-nozzle')).toEqual(['Nozzle temperature', '200–220 °C', 'Düsentemperatur', '200–220 °C']);
    expect(words('right-bed')).toEqual(['Bed temperature', '60 °C', 'Druckbetttemperatur', '60 °C']);
    expect(words('right-drying')).toEqual(['Drying', '55 °C · 6 h', 'Trocknung', '55 °C · 6 h']);
    expect(words('right-colour-code')).toEqual(['Colour code', '#RRGGBB', 'Farbcode', '#RRGGBB']);
  });
});

describe.each([
  [SHIPPING_LABEL, 'paper-54x101', 8.1, 88.7, [12.5, 25.5, 38.5], 13, 24],
  [LARGE_SHIPPING_LABEL, 'paper-59x102', 8.5, 89, [12.5, 27, 41.5], 14.5, 26],
] as const)('Shipping label on %s', (id, mediaId, x, w, recipientYs, recipientH, recipientPt) => {
  const design = templateDesign(templateById(id)!, mediaById(mediaId), NEW_TAPE_LENGTH);

  it('is named Shipping label in English and German', () => {
    expect(templateById(id)?.name).toEqual({ en: 'Shipping label', de: 'Versandetikett' });
  });

  it('lists the sender, the Line, then name, street and town', () => {
    expect(design.elements.map((element) => [element.field?.key, element.kind])).toEqual([
      ['sender', 'text'],
      ['rule', 'line'],
      ['name', 'text'],
      ['street', 'text'],
      ['town', 'text'],
    ]);
  });

  it('puts the sender on one 8 pt line at the top', () => {
    expect(byKey(design.elements, 'sender')).toMatchObject({
      box: { x, y: 2.5, w, h: 5 },
      sizePt: 8,
      bold: false,
      fit: 'shrink-to-fit',
      horizontalAlign: 'left',
      verticalAlign: 'middle',
      locked: true,
    });
  });

  it('rules the sender off with a Locked solid 0.3 mm Line', () => {
    expect(byKey(design.elements, 'rule')).toMatchObject({
      kind: 'line',
      box: { x, y: 8.5, w, h: 0.3 },
      orientation: 'horizontal',
      style: 'solid',
      locked: true,
    });
  });

  it.each([
    ['name', 0, true],
    ['street', 1, false],
    ['town', 2, false],
  ] as const)('draws the recipient %s at its box, large, left and middle', (key, n, bold) => {
    expect(byKey(design.elements, key)).toMatchObject({
      box: { x, y: recipientYs[n], w, h: recipientH },
      sizePt: recipientPt,
      bold,
      fit: 'shrink-to-fit',
      horizontalAlign: 'left',
      verticalAlign: 'middle',
      locked: true,
    });
  });

  it('makes every Text a single-line Field that shrinks to 5.5 pt', () => {
    for (const key of ['sender', 'name', 'street', 'town']) {
      expect(templateField({ template: id, key })).toMatchObject({ singleLine: true, minSizePt: 5.5 });
    }
  });

  it('words every Hint and Example as the spec does', () => {
    const words = (key: string) => {
      const field = templateField({ template: id, key })!;
      return [field.hint?.en, field.example?.en, field.hint?.de, field.example?.de];
    };

    expect(words('sender')).toEqual([
      'Sender (one line)',
      'Jane Doe · 1 Sample Street · Sampletown AB1 2CD',
      'Absender (eine Zeile)',
      'Erika Mustermann · Musterstraße 1 · 12345 Musterstadt',
    ]);
    expect(words('name')).toEqual(['Name', 'Jane Doe', 'Name', 'Erika Mustermann']);
    expect(words('street')).toEqual(['Street and number', '1 Sample Street', 'Straße und Hausnummer', 'Musterstraße 1']);
    expect(words('town')).toEqual(['Town and postcode', 'Sampletown AB1 2CD', 'PLZ und Ort', '12345 Musterstadt']);
    expect(templateField({ template: id, key: 'rule' })?.hint).toBeUndefined();
  });
});

describe('fieldText', () => {
  const design = templateDesign(templateById(SPOOLS)!, SHIPPING, NEW_TAPE_LENGTH);
  const captions = byKey(design.elements, 'left-captions');

  it('draws an untouched prefill from the catalogue in the language asked for', () => {
    expect(captions.kind === 'text' && fieldText(captions, 'de')).toBe('Düse:\nDruckbett:\nTrocknung:\nRGB:');
  });

  it('draws the Text’s own text once it was edited, even when emptied', () => {
    expect(captions.kind === 'text' && fieldText({ ...captions, text: '' }, 'de')).toBe('');
  });

  it('draws nothing for `text: null` without a prefill', () => {
    expect(captions.kind === 'text' && fieldText({ ...captions, field: { template: 'gone', key: 'x' } }, 'en')).toBe('');
  });
});

function byKey(elements: readonly DesignElement[], key: string): DesignElement {
  const found = elements.find((element) => element.field?.key === key);
  if (found === undefined) {
    throw new Error(`no Field ${key}`);
  }
  return found;
}
