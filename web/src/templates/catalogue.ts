/*
 * The Template catalogue: the built-in Templates, beside the Media catalogue and changed by a developer only.
 *
 * - Template ids and Field keys are stable slugs, never renamed once released: Drafts refer to them.
 * - Every Media starts with *Text*, the only Template not bound to a Media. Every other Template is bound to exactly
 *   one Media, and its mm boxes are drawn for that Media and never scaled.
 * - Authoring rules: Elements may cross the inset guide, but printed content stays about 1 mm inside the printable
 *   edge; no Text below 5.5 pt. Fit is checked with the real subset fonts in `catalogue.browser.test.ts`.
 * - Hints, Examples and prefills are dummy values only.
 */
import type { Box } from '../design/Box.ts';
import type { TapeLength } from '../design/Design.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import type { FieldRef } from '../design/FieldRef.ts';
import { freshDesign, NEW_TEXT_FORMAT, TEXT_TEMPLATE_FIELD, type TextFormat } from '../design/newDesign.ts';
import type { Design } from '../design/Design.ts';
import type { TextElement } from '../design/TextElement.ts';
import type { LanguageCode } from '../i18n/languages.ts';
import type { Media } from '../media/Media.ts';
import type { LocalizedName } from '../media/LocalizedName.ts';
import { localized } from '../media/localized.ts';
import type { Template } from './Template.ts';
import type { TemplateField } from './TemplateField.ts';

/** The Shrink to fit floor of single-line Text Fields, in pt. */
const SINGLE_LINE_FLOOR_PT = 5.5;

/** A single-line Text Field: Shrink to fit with the 5.5 pt floor, aligned left / middle unless `format` says otherwise. */
function singleLine(key: string, box: Box, format: Partial<TextFormat>, words: Pick<TemplateField, 'hint' | 'example'>): TemplateField {
  return {
    key,
    seed: textSeed(box, { fit: 'shrink-to-fit', horizontalAlign: 'left', verticalAlign: 'middle', ...format }),
    ...words,
    singleLine: true,
    minSizePt: SINGLE_LINE_FLOOR_PT,
  };
}

function textSeed(box: Box | null, format: Partial<TextFormat>): Omit<TextElement, 'id' | 'field'> {
  return { kind: 'text', box, locked: true, ...NEW_TEXT_FORMAT, ...format, autoWidth: false };
}

/** The same Field moved `dx` mm along, under `prefix-` its key. */
function shifted(field: TemplateField, prefix: string, dx: number): TemplateField {
  const seed = field.seed;
  const box = seed.box === null ? null : { ...seed.box, x: seed.box.x + dx };
  return { ...field, key: `${prefix}-${field.key}`, seed: { ...seed, box } as TemplateField['seed'] };
}

/** A Locked Image slot for a logo, under the key `logo`. */
function logo(box: Box, hint: LocalizedName): TemplateField {
  return { key: 'logo', seed: { kind: 'image', box, locked: true, photo: false }, hint, singleLine: false };
}

/** A Locked QR code for a link, error correction M, under the key `link`. */
function qrLink(box: Box): TemplateField {
  return {
    key: 'link',
    seed: { kind: 'barcode', box, locked: true, symbology: 'qr', data: '', options: { errorCorrection: 'M' } },
    hint: { en: 'Link', de: 'Link' },
    example: { en: 'https://example.com', de: 'https://example.com' },
    singleLine: true,
  };
}

/** One half of *Filament spools (2 per label)*, in half-local mm (#104). */
const SPOOL_HALF: readonly TemplateField[] = [
  logo({ x: 6, y: 2.5, w: 23.5, h: 10 }, { en: 'Brand logo', de: 'Markenlogo' }),
  qrLink({ x: 29.5, y: 2.5, w: 20, h: 20 }),
  singleLine('material', { x: 6, y: 13.5, w: 23.5, h: 7 }, { sizePt: 14, bold: true, invert: true }, {
    hint: { en: 'Material', de: 'Material' },
    example: { en: 'PLA', de: 'PLA' },
  }),
  singleLine('colour', { x: 6, y: 23, w: 42.5, h: 6 }, { sizePt: 12, bold: true }, {
    hint: { en: 'Colour', de: 'Farbe' },
    example: { en: 'Red', de: 'Rot' },
  }),
  // Four rows on a 5.5 mm pitch: a prefilled caption, then its value, each a single-line Field of its own.
  ...(
    [
      ['nozzle', { en: 'Nozzle:', de: 'Düse:' }, { en: 'Nozzle temperature', de: 'Düsentemperatur' }, '200–220 °C'],
      ['bed', { en: 'Bed Temp:', de: 'Druckbett:' }, { en: 'Bed temperature', de: 'Druckbetttemperatur' }, '60 °C'],
      ['drying', { en: 'Drying:', de: 'Trocknung:' }, { en: 'Drying', de: 'Trocknung' }, '55 °C · 6 h'],
      ['colour-code', { en: 'RGB:', de: 'RGB:' }, { en: 'Colour code', de: 'Farbcode' }, '#RRGGBB'],
    ] as const
  ).flatMap(([key, caption, hint, example], n) => {
    const y = 30 + n * 5.5;
    return [
      {
        ...singleLine(`${key}-caption`, { x: 6, y, w: 20, h: 5.5 }, { text: null, sizePt: 8 }, { hint: { en: 'Caption', de: 'Beschriftung' } }),
        prefill: caption,
      },
      singleLine(key, { x: 26, y, w: 22.5, h: 5.5 }, { sizePt: 8, horizontalAlign: 'right' }, { hint, example: { en: example, de: example } }),
    ];
  }),
];

/** A person's name, on address lines and the Business card. */
const NAME_WORDS = { hint: { en: 'Name', de: 'Name' }, example: { en: 'Jane Doe', de: 'Erika Mustermann' } };

/** Where the three address lines go: one column at `x`, `w` × `h` each, at the three `ys` (Name, Street, Town). */
interface AddressColumn {
  readonly x: number;
  readonly ys: readonly [number, number, number];
  readonly w: number;
  readonly h: number;
  readonly sizePt: number;
}

/** Name, Street and number, Town and postcode: single-line, `sizePt`, the Name bold. */
function addressLines(column: AddressColumn): TemplateField[] {
  const { x, w, h, sizePt } = column;
  const [nameY, streetY, townY] = column.ys;
  return [
    singleLine('name', { x, y: nameY, w, h }, { sizePt, bold: true }, NAME_WORDS),
    singleLine('street', { x, y: streetY, w, h }, { sizePt }, {
      hint: { en: 'Street and number', de: 'Straße und Hausnummer' },
      example: { en: '1 Sample Street', de: 'Musterstraße 1' },
    }),
    singleLine('town', { x, y: townY, w, h }, { sizePt }, {
      hint: { en: 'Town and postcode', de: 'PLZ und Ort' },
      example: { en: 'Sampletown AB1 2CD', de: '12345 Musterstadt' },
    }),
  ];
}

const LOGO_HINT = { en: 'Logo', de: 'Logo' };

/** Where the dotted cut Line runs between the two spool halves. */
const SPOOL_CUT_MM = 50.5;

/**
 * The right half is a copy of the left one, this far along: less than the cut, so the right half's logo and Material
 * start as far after the cut as the left QR code's dark modules end before it (its quiet zone lies inside its box).
 */
const SPOOL_RIGHT_HALF_MM = 47.5;

/** *Shipping label*: a one-line 8 pt sender, a solid 0.3 mm Line under it, then the large recipient, all as wide as it. */
function shippingLabel(media: string, recipient: AddressColumn): Template {
  const { x, w } = recipient;
  return {
    id: `${media}-shipping-label`,
    name: { en: 'Shipping label', de: 'Versandetikett' },
    media,
    fields: [
      singleLine('sender', { x, y: 2.5, w, h: 5 }, { sizePt: 8 }, {
        hint: { en: 'Sender (one line)', de: 'Absender (eine Zeile)' },
        example: { en: 'Jane Doe · 1 Sample Street · Sampletown AB1 2CD', de: 'Erika Mustermann · Musterstraße 1 · 12345 Musterstadt' },
      }),
      { key: 'rule', seed: { kind: 'line', box: { x, y: 8.5, w, h: 0.3 }, locked: true, orientation: 'horizontal', style: 'solid' }, singleLine: false },
      ...addressLines(recipient),
    ],
  };
}

export const TEMPLATES: readonly Template[] = [
  {
    id: 'text',
    name: { en: 'Text', de: 'Text' },
    media: null,
    fields: [
      {
        key: TEXT_TEMPLATE_FIELD.key,
        // Frame-following; its lock and auto width are the Media's (`textTemplateText`).
        seed: textSeed(null, {}),
        hint: { en: 'Text', de: 'Text' },
        example: { en: 'Type here', de: 'Hier tippen' },
        singleLine: false,
      },
    ],
  },
  {
    // Address 28×89: printable x 5.8–87.4, y 1.5–26.8. [Default] layout.
    id: 'paper-28x89-address',
    name: { en: 'Address', de: 'Adresse' },
    media: 'paper-28x89',
    fields: addressLines({ x: 8.5, ys: [2.5, 10.3, 18.1], w: 76.3, h: 7.5, sizePt: 14 }),
  },
  {
    id: 'paper-28x89-logo-address',
    name: { en: 'Logo + address', de: 'Logo + Adresse' },
    media: 'paper-28x89',
    fields: [logo({ x: 8.5, y: 2.5, w: 20, h: 23.1 }, LOGO_HINT), ...addressLines({ x: 31, ys: [2.5, 10.3, 18.1], w: 53.8, h: 7.5, sizePt: 12 })],
  },
  {
    // Large address 36×89: printable x 6.0–87.4, y 1.5–34.7. [Default] layout.
    id: 'paper-36x89-address',
    name: { en: 'Address', de: 'Adresse' },
    media: 'paper-36x89',
    fields: addressLines({ x: 8.7, ys: [2.5, 12.9, 23.3], w: 76, h: 10, sizePt: 18 }),
  },
  {
    id: 'paper-36x89-logo-address',
    name: { en: 'Logo + address', de: 'Logo + Adresse' },
    media: 'paper-36x89',
    fields: [logo({ x: 8.7, y: 2.5, w: 28, h: 30.8 }, LOGO_HINT), ...addressLines({ x: 39.5, ys: [2.5, 12.9, 23.3], w: 45.3, h: 10, sizePt: 14 })],
  },
  {
    // Return address 25×54: printable x 2.6–52.8, y 1.4–24.4. [Default] layout.
    id: 'paper-25x54-return-address',
    name: { en: 'Return address', de: 'Absender' },
    media: 'paper-25x54',
    fields: addressLines({ x: 5.2, ys: [2.5, 9.5, 16.5], w: 45, h: 6.9, sizePt: 10 }),
  },
  {
    // Shipping 54×101: printable x 5.5–99.4, y 1.5–53.0.
    id: 'paper-54x101-filament-spools',
    name: { en: 'Filament spools (2 per label)', de: 'Filamentspulen (2 pro Etikett)' },
    media: 'paper-54x101',
    fields: [
      // A vertical dotted cut Line centred on 50.5 mm, across the printable height.
      { key: 'cut', seed: { kind: 'line', box: { x: SPOOL_CUT_MM - 0.25, y: 1.5, w: 0.5, h: 51.5 }, locked: true, orientation: 'vertical', style: 'dotted' }, singleLine: false },
      ...SPOOL_HALF.map((field) => shifted(field, 'left', 0)),
      ...SPOOL_HALF.map((field) => shifted(field, 'right', SPOOL_RIGHT_HALF_MM)),
    ],
  },
  // Shipping 54×101: printable x 5.5–99.4, y 1.5–53.0.
  shippingLabel('paper-54x101', { x: 8.1, ys: [12.5, 25.5, 38.5], w: 88.7, h: 13, sizePt: 24 }),
  // Large shipping 59×102: printable x 5.9–100.1, y 1.4–57.7.
  shippingLabel('paper-59x102', { x: 8.5, ys: [12.5, 27, 41.5], w: 89, h: 14.5, sizePt: 26 }),
  {
    // Lever arch 59×190: printable x 5.7–188.6, y 1.4–57.7. [Default] layout.
    id: 'paper-59x190-lever-arch-spine',
    name: { en: 'Lever arch spine', de: 'Rückenschild' },
    media: 'paper-59x190',
    fields: [
      {
        key: 'title',
        seed: textSeed({ x: 8.3, y: 2.5, w: 177.7, h: 36 }, { bold: true, fit: 'fit', horizontalAlign: 'center', verticalAlign: 'middle' }),
        hint: { en: 'Title', de: 'Titel' },
        example: { en: 'Invoices', de: 'Rechnungen' },
        singleLine: false,
      },
      {
        key: 'subtitle',
        seed: textSeed({ x: 8.3, y: 40.5, w: 177.7, h: 16 }, { fit: 'fit', horizontalAlign: 'center', verticalAlign: 'middle' }),
        hint: { en: 'Subtitle', de: 'Untertitel' },
        example: { en: '2026', de: '2026' },
        singleLine: false,
      },
    ],
  },
  {
    // Appointment card 51×89: printable x 9.5–87.4, y 3.1–49.8. [Default] layout.
    id: 'paper-51x89-business-card',
    name: { en: 'Business card', de: 'Visitenkarte' },
    media: 'paper-51x89',
    fields: [
      logo({ x: 12.1, y: 4.1, w: 20, h: 20 }, LOGO_HINT),
      singleLine('name', { x: 35, y: 6, w: 49.8, h: 7 }, { sizePt: 14, bold: true }, NAME_WORDS),
      singleLine('role', { x: 35, y: 13, w: 49.8, h: 5 }, { sizePt: 10 }, {
        hint: { en: 'Role', de: 'Funktion' },
        example: { en: 'Project lead', de: 'Projektleitung' },
      }),
      singleLine('phone', { x: 12.1, y: 35, w: 50.7, h: 5.5 }, { sizePt: 10 }, {
        hint: { en: 'Phone', de: 'Telefon' },
        example: { en: '+49 30 1234567', de: '+49 30 1234567' },
      }),
      singleLine('email', { x: 12.1, y: 41, w: 50.7, h: 5.5 }, { sizePt: 10 }, {
        hint: { en: 'Email', de: 'E-Mail' },
        example: { en: 'name@example.com', de: 'name@example.com' },
      }),
      qrLink({ x: 64.8, y: 28.8, w: 20, h: 20 }),
    ],
  },
];

export function templateById(id: string): Template | undefined {
  return TEMPLATES.find((template) => template.id === id);
}

/** The Templates offered for a Media: *Text* first, then the ones bound to it, in catalogue order. */
export function templatesFor(media: Media): readonly Template[] {
  return TEMPLATES.filter((template) => template.media === null || template.media === media.id);
}

/** The catalogue entry of a Field, or `undefined` when its Template or key no longer exists. */
export function templateField(ref: FieldRef): TemplateField | undefined {
  return templateById(ref.template)?.fields.find((field) => field.key === ref.key);
}

/** The Elements applying a Template gives, ids `e1`… in Field order; *Text* gives the Media's fresh Design. */
export function templateDesign(template: Template, media: Media, tapeLength: TapeLength): Design {
  if (template.media === null) {
    return { ...freshDesign(media), tapeLength };
  }
  const elements = template.fields.map(
    (field, i) => ({ ...field.seed, id: `e${i + 1}`, field: { template: template.id, key: field.key } }) as DesignElement,
  );
  return { elements, tapeLength };
}

/** What a Text draws and prints: its own text, or while untouched (`null`) its Field's prefill in `language`. */
export function fieldText(text: TextElement, language: LanguageCode): string {
  if (text.text !== null) {
    return text.text;
  }
  const prefill = text.field === undefined ? undefined : templateField(text.field)?.prefill;
  return prefill === undefined ? '' : localized(prefill, language);
}
