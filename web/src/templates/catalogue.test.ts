import { describe, expect, it } from 'vitest';
import { BarcodeFit } from '../design/BarcodeFit.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import { NEW_TAPE_LENGTH, freshDesign } from '../design/newDesign.ts';
import { MEDIA, mediaById } from '../media/catalogue.ts';
import { dpiOf } from '../media/dots.ts';
import { fieldText, templateById, templateDesign, templateField, templatesFor, TEMPLATES } from './catalogue.ts';

const SHIPPING = mediaById('paper-54x101');
const SPOOLS = 'paper-54x101-filament-spools';
const SHIPPING_LABEL = 'paper-54x101-shipping-label';
const LARGE_SHIPPING_LABEL = 'paper-59x102-shipping-label';
const SPINE = 'paper-59x190-lever-arch-spine';
const CARD = 'paper-51x89-business-card';

describe('Template catalogue', () => {
  it('starts with Text, the only Template not bound to a Media, under stable slugs', () => {
    expect(TEMPLATES.map((template) => [template.id, template.media])).toEqual([
      ['text', null],
      ['paper-28x89-address', 'paper-28x89'],
      ['paper-28x89-logo-address', 'paper-28x89'],
      ['paper-36x89-address', 'paper-36x89'],
      ['paper-36x89-logo-address', 'paper-36x89'],
      ['paper-25x54-return-address', 'paper-25x54'],
      [SPOOLS, 'paper-54x101'],
      [SHIPPING_LABEL, 'paper-54x101'],
      [LARGE_SHIPPING_LABEL, 'paper-59x102'],
      [SPINE, 'paper-59x190'],
      [CARD, 'paper-51x89'],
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

  it('offers Address and Logo + address on both address sizes, and Return address on 25×54', () => {
    expect(ids(templatesFor(mediaById('paper-28x89')))).toEqual(['text', 'paper-28x89-address', 'paper-28x89-logo-address']);
    expect(ids(templatesFor(mediaById('paper-36x89')))).toEqual(['text', 'paper-36x89-address', 'paper-36x89-logo-address']);
    expect(ids(templatesFor(mediaById('paper-25x54')))).toEqual(['text', 'paper-25x54-return-address']);
  });

  it('offers Lever arch spine on Lever arch', () => {
    expect(ids(templatesFor(mediaById('paper-59x190')))).toEqual(['text', SPINE]);
  });

  it('offers Business card on Appointment card', () => {
    expect(ids(templatesFor(mediaById('paper-51x89')))).toEqual(['text', CARD]);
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

    expect(byKey(design.elements, 'left-nozzle-caption')).toMatchObject({ kind: 'text', text: null });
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
    ['nozzle-caption', 'text', { x: 6, y: 30, w: 20, h: 5.5 }],
    ['nozzle', 'text', { x: 26, y: 30, w: 22.5, h: 5.5 }],
    ['bed-caption', 'text', { x: 6, y: 35.5, w: 20, h: 5.5 }],
    ['bed', 'text', { x: 26, y: 35.5, w: 22.5, h: 5.5 }],
    ['drying-caption', 'text', { x: 6, y: 41, w: 20, h: 5.5 }],
    ['drying', 'text', { x: 26, y: 41, w: 22.5, h: 5.5 }],
    ['colour-code-caption', 'text', { x: 6, y: 46.5, w: 20, h: 5.5 }],
    ['colour-code', 'text', { x: 26, y: 46.5, w: 22.5, h: 5.5 }],
  ] as const)('puts %s at its box in the left half and 47.5 mm further in the right', (key, kind, box) => {
    const left = byKey(design.elements, `left-${key}`);
    const right = byKey(design.elements, `right-${key}`);

    expect(left.kind).toBe(kind);
    expect(left.box).toEqual(box);
    expect(right.box).toEqual({ ...box, x: box.x + 47.5 });
  });

  it('draws Material 14 pt bold, inverted and left-aligned, shrinking to fit down to 5.5 pt', () => {
    expect(byKey(design.elements, 'left-material')).toMatchObject({
      sizePt: 14,
      bold: true,
      invert: true,
      fit: 'shrink-to-fit',
      horizontalAlign: 'left',
      verticalAlign: 'middle',
    });
    expect(templateField({ template: SPOOLS, key: 'left-material' })?.minSizePt).toBe(5.5);
  });

  it('draws Colour 12 pt bold, left and middle', () => {
    expect(byKey(design.elements, 'right-colour')).toMatchObject({ sizePt: 12, bold: true, invert: false, fit: 'shrink-to-fit', horizontalAlign: 'left', verticalAlign: 'middle' });
  });

  it('prefills one 8 pt single-line caption per value, level with it, in English and German', () => {
    const captions = ['nozzle', 'bed', 'drying', 'colour-code'].map((key) => templateField({ template: SPOOLS, key: `left-${key}-caption` })!);

    for (const key of ['nozzle', 'bed', 'drying', 'colour-code']) {
      expect(byKey(design.elements, `left-${key}-caption`)).toMatchObject({ sizePt: 8, fit: 'shrink-to-fit', horizontalAlign: 'left', verticalAlign: 'middle' });
    }
    expect(captions.map((field) => [field.prefill?.en, field.prefill?.de])).toEqual([
      ['Nozzle:', 'Düse:'],
      ['Bed Temp:', 'Druckbett:'],
      ['Drying:', 'Trocknung:'],
      ['RGB:', 'RGB:'],
    ]);
    expect(captions.every((field) => field.singleLine && field.minSizePt === 5.5)).toBe(true);
    expect(captions[0]?.hint).toEqual({ en: 'Caption', de: 'Beschriftung' });
  });

  it('lists each caption before its value, so Tab goes along the row', () => {
    const keys = templateById(SPOOLS)!.fields.map((field) => field.key).filter((key) => key.startsWith('left-'));

    expect(keys.slice(-8)).toEqual([
      'left-nozzle-caption',
      'left-nozzle',
      'left-bed-caption',
      'left-bed',
      'left-drying-caption',
      'left-drying',
      'left-colour-code-caption',
      'left-colour-code',
    ]);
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

describe('Lever arch spine', () => {
  const design = templateDesign(templateById(SPINE)!, mediaById('paper-59x190'), NEW_TAPE_LENGTH);

  it('is named Lever arch spine in English and German', () => {
    expect(templateById(SPINE)?.name).toEqual({ en: 'Lever arch spine', de: 'Rückenschild' });
  });

  it.each([
    ['title', { x: 8.3, y: 2.5, w: 177.7, h: 36 }, true],
    ['subtitle', { x: 8.3, y: 40.5, w: 177.7, h: 16 }, false],
  ] as const)('draws the %s at its box, Fit, centred, as a multi-line Locked Text', (key, box, bold) => {
    expect(byKey(design.elements, key)).toMatchObject({
      kind: 'text',
      box,
      locked: true,
      text: '',
      bold,
      fit: 'fit',
      horizontalAlign: 'center',
      verticalAlign: 'middle',
    });
    expect(templateField({ template: SPINE, key })).toMatchObject({ singleLine: false });
  });

  it('lists Title before Subtitle', () => {
    expect(design.elements.map((element) => element.field?.key)).toEqual(['title', 'subtitle']);
  });

  it('words Title and Subtitle as the spec does', () => {
    expect(words(SPINE, 'title')).toEqual(['Title', 'Invoices', 'Titel', 'Rechnungen']);
    expect(words(SPINE, 'subtitle')).toEqual(['Subtitle', '2026', 'Untertitel', '2026']);
  });
});

describe('Business card', () => {
  const design = templateDesign(templateById(CARD)!, mediaById('paper-51x89'), NEW_TAPE_LENGTH);

  it('is named Business card in English and German', () => {
    expect(templateById(CARD)?.name).toEqual({ en: 'Business card', de: 'Visitenkarte' });
  });

  it('lists the Logo, Name, Role, Phone, Email, then the QR code', () => {
    expect(design.elements.map((element) => [element.field?.key, element.kind])).toEqual([
      ['logo', 'image'],
      ['name', 'text'],
      ['role', 'text'],
      ['phone', 'text'],
      ['email', 'text'],
      ['link', 'barcode'],
    ]);
  });

  it('puts a Locked Logo slot top left and a Locked QR code bottom right', () => {
    expect(byKey(design.elements, 'logo')).toMatchObject({ box: { x: 12.1, y: 4.1, w: 20, h: 20 }, locked: true });
    expect(byKey(design.elements, 'link')).toMatchObject({
      box: { x: 64.8, y: 28.8, w: 20, h: 20 },
      locked: true,
      symbology: 'qr',
      data: '',
      options: { errorCorrection: 'M' },
    });
  });

  it.each([
    ['name', { x: 35, y: 6, w: 49.8, h: 7 }, 14, true],
    ['role', { x: 35, y: 13, w: 49.8, h: 5 }, 10, false],
    ['phone', { x: 12.1, y: 35, w: 50.7, h: 5.5 }, 10, false],
    ['email', { x: 12.1, y: 41, w: 50.7, h: 5.5 }, 10, false],
  ] as const)('draws %s at its box as a single-line Field, left and middle', (key, box, sizePt, bold) => {
    expect(byKey(design.elements, key)).toMatchObject({
      kind: 'text',
      box,
      locked: true,
      text: '',
      sizePt,
      bold,
      fit: 'shrink-to-fit',
      horizontalAlign: 'left',
      verticalAlign: 'middle',
    });
    expect(templateField({ template: CARD, key })).toMatchObject({ singleLine: true, minSizePt: 5.5 });
  });

  it('keeps 5 dots per module, at least the 4 a phone needs, for a typical 46-character link', () => {
    const link = byKey(design.elements, 'link');
    if (link.kind !== 'barcode') {
      throw new Error('the link Field is not a QR code');
    }
    const typical = { ...link, data: 'https://www.example.com/team/jane-doe?ref=card' };

    expect(new BarcodeFit().fit(typical, 25.4 / dpiOf(mediaById('paper-51x89'))).code?.dotsPerModule).toBe(5);
  });

  it('words every Hint and Example as the spec does', () => {
    expect(words(CARD, 'logo')).toEqual(['Logo', undefined, 'Logo', undefined]);
    expect(words(CARD, 'name')).toEqual(['Name', 'Jane Doe', 'Name', 'Erika Mustermann']);
    expect(words(CARD, 'role')).toEqual(['Role', 'Project lead', 'Funktion', 'Projektleitung']);
    expect(words(CARD, 'phone')).toEqual(['Phone', '+49 30 1234567', 'Telefon', '+49 30 1234567']);
    expect(words(CARD, 'email')).toEqual(['Email', 'name@example.com', 'E-Mail', 'name@example.com']);
    expect(words(CARD, 'link')).toEqual(['Link', 'https://example.com', 'Link', 'https://example.com']);
  });
});

describe('Address', () => {
  it.each([
    ['paper-28x89-address', 14, [
      ['name', { x: 8.5, y: 2.5, w: 76.3, h: 7.5 }, true],
      ['street', { x: 8.5, y: 10.3, w: 76.3, h: 7.5 }, false],
      ['town', { x: 8.5, y: 18.1, w: 76.3, h: 7.5 }, false],
    ]],
    ['paper-36x89-address', 18, [
      ['name', { x: 8.7, y: 2.5, w: 76, h: 10 }, true],
      ['street', { x: 8.7, y: 12.9, w: 76, h: 10 }, false],
      ['town', { x: 8.7, y: 23.3, w: 76, h: 10 }, false],
    ]],
  ] as const)('%s has three single-line %d pt Text Fields, the Name bold', (id, sizePt, fields) => {
    const template = templateById(id)!;
    const design = templateDesign(template, mediaById(template.media!), NEW_TAPE_LENGTH);

    expect(design.elements.map((element) => element.field?.key)).toEqual(['name', 'street', 'town']);
    for (const [key, box, bold] of fields) {
      expect(byKey(design.elements, key)).toMatchObject({
        kind: 'text',
        box,
        locked: true,
        text: '',
        sizePt,
        bold,
        fit: 'shrink-to-fit',
        horizontalAlign: 'left',
        verticalAlign: 'middle',
      });
      expect(templateField({ template: id, key })).toMatchObject({ singleLine: true, minSizePt: 5.5 });
    }
  });
});

describe('Logo + address', () => {
  it.each([
    ['paper-28x89-logo-address', 12, { x: 8.5, y: 2.5, w: 20, h: 23.1 }, [
      ['name', { x: 31, y: 2.5, w: 53.8, h: 7.5 }],
      ['street', { x: 31, y: 10.3, w: 53.8, h: 7.5 }],
      ['town', { x: 31, y: 18.1, w: 53.8, h: 7.5 }],
    ]],
    ['paper-36x89-logo-address', 14, { x: 8.7, y: 2.5, w: 28, h: 30.8 }, [
      ['name', { x: 39.5, y: 2.5, w: 45.3, h: 10 }],
      ['street', { x: 39.5, y: 12.9, w: 45.3, h: 10 }],
      ['town', { x: 39.5, y: 23.3, w: 45.3, h: 10 }],
    ]],
  ] as const)('%s puts a Logo slot left of three %d pt address lines', (id, sizePt, logoBox, fields) => {
    const template = templateById(id)!;
    const design = templateDesign(template, mediaById(template.media!), NEW_TAPE_LENGTH);

    expect(design.elements.map((element) => element.field?.key)).toEqual(['logo', 'name', 'street', 'town']);
    expect(byKey(design.elements, 'logo')).toMatchObject({ kind: 'image', box: logoBox, locked: true });
    expect(templateField({ template: id, key: 'logo' })?.hint).toEqual({ en: 'Logo', de: 'Logo' });
    for (const [key, box] of fields) {
      expect(byKey(design.elements, key)).toMatchObject({ kind: 'text', box, sizePt, bold: key === 'name', fit: 'shrink-to-fit' });
    }
  });
});

describe('Return address', () => {
  it('has three single-line 10 pt Text Fields, the Name bold', () => {
    const design = templateDesign(templateById('paper-25x54-return-address')!, mediaById('paper-25x54'), NEW_TAPE_LENGTH);

    expect(design.elements.map((element) => [element.field?.key, element.box])).toEqual([
      ['name', { x: 5.2, y: 2.5, w: 45, h: 6.9 }],
      ['street', { x: 5.2, y: 9.5, w: 45, h: 6.9 }],
      ['town', { x: 5.2, y: 16.5, w: 45, h: 6.9 }],
    ]);
    expect(design.elements.map((element) => element.kind === 'text' && [element.sizePt, element.bold, element.horizontalAlign])).toEqual([
      [10, true, 'left'],
      [10, false, 'left'],
      [10, false, 'left'],
    ]);
  });
});

describe('Address Fields wording', () => {
  it.each(['paper-28x89-address', 'paper-28x89-logo-address', 'paper-36x89-address', 'paper-36x89-logo-address', 'paper-25x54-return-address'])(
    '%s words Name, Street and number, Town and postcode as the spec does',
    (id) => {
      const words = (key: string) => {
        const field = templateField({ template: id, key })!;
        return [field.hint?.en, field.example?.en, field.hint?.de, field.example?.de];
      };

      expect(words('name')).toEqual(['Name', 'Jane Doe', 'Name', 'Erika Mustermann']);
      expect(words('street')).toEqual(['Street and number', '1 Sample Street', 'Straße und Hausnummer', 'Musterstraße 1']);
      expect(words('town')).toEqual(['Town and postcode', 'Sampletown AB1 2CD', 'PLZ und Ort', '12345 Musterstadt']);
    },
  );
});

describe('fieldText', () => {
  const design = templateDesign(templateById(SPOOLS)!, SHIPPING, NEW_TAPE_LENGTH);
  const captions = byKey(design.elements, 'left-nozzle-caption');

  it('draws an untouched prefill from the catalogue in the language asked for', () => {
    expect(captions.kind === 'text' && fieldText(captions, 'de')).toBe('Düse:');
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

/** A Field's Hint and Example, en then de. */
function words(template: string, key: string): (string | undefined)[] {
  const field = templateField({ template, key })!;
  return [field.hint?.en, field.example?.en, field.hint?.de, field.example?.de];
}

function ids(templates: readonly { id: string }[]): string[] {
  return templates.map((template) => template.id);
}
