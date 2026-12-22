/*
 * The Media catalogue: every Media and Tape type the designer offers.
 *
 * - Picker order is list order; the first entry is the fallback Media.
 * - IDs are stable slugs and are never renamed once released: saved state refers to them.
 * - PPD geometry is copied verbatim from DYMO's PPD files, FileVersion "3.1":
 *   `lw450dt.ppd` (Tape printer) and `lw450dl.ppd` (Label printer). Each entry names its lines.
 *   Names like `w79h252.2` are the PPD's option keywords (the suffix only tells sizes apart); the numbers
 *   stored are the values those lines set, e.g. `PageSize[79 252]`.
 * - Product numbers are comments only; the README's media table lists them too.
 * - To add a paper size, follow "Adding a paper size" in docs/v1-spec.md.
 */
import type { Media } from './Media.ts';
import type { TapeType } from './TapeType.ts';

export const MEDIA = [
  // D1 tape: the "Continuous" page sizes, since tape length is set by the Design.
  {
    // D1 6 mm, e.g. 43613 (black on white). lw450dt.ppd:237 *PageSize w18h4000, :275 *ImageableArea w18h4000
    id: 'tape-6',
    kind: 'tape',
    name: { en: '6 mm tape', de: '6-mm-Band' },
    widthMm: 6,
    ppd: { pageSize: [18, 4000], imageableArea: [1.60, 30.00, 16.00, 3970.00] },
  },
  {
    // D1 9 mm, e.g. 40913 (black on white). lw450dt.ppd:239 *PageSize w26h4000, :277 *ImageableArea w26h4000
    id: 'tape-9',
    kind: 'tape',
    name: { en: '9 mm tape', de: '9-mm-Band' },
    widthMm: 9,
    ppd: { pageSize: [26, 4000], imageableArea: [2.80, 30.00, 22.80, 3970.00] },
  },
  {
    // D1 12 mm, 45010–45021 (one per colour). lw450dt.ppd:243 *PageSize w35h4000, :281 *ImageableArea w35h4000
    id: 'tape-12',
    kind: 'tape',
    name: { en: '12 mm tape', de: '12-mm-Band' },
    widthMm: 12,
    ppd: { pageSize: [35, 4000], imageableArea: [4.40, 30.00, 30.00, 3970.00] },
  },
  {
    // D1 19 mm, e.g. 45803 (black on white). lw450dt.ppd:245 *PageSize w55h4000, :283 *ImageableArea w55h4000
    id: 'tape-19',
    kind: 'tape',
    name: { en: '19 mm tape', de: '19-mm-Band' },
    widthMm: 19,
    ppd: { pageSize: [55, 4000], imageableArea: [7.20, 30.00, 47.20, 3970.00] },
  },
  {
    // D1 24 mm, e.g. 53713 (black on white). lw450dt.ppd:247 *PageSize w68h4000, :285 *ImageableArea w68h4000
    id: 'tape-24',
    kind: 'tape',
    name: { en: '24 mm tape', de: '24-mm-Band' },
    widthMm: 24,
    ppd: { pageSize: [68, 4000], imageableArea: [8.40, 30.00, 59.60, 3970.00] },
  },
  {
    // 99010 Standard Address. lw450dl.ppd:199 *PageSize w79h252.2, :329 *ImageableArea w79h252.2
    id: 'paper-28x89',
    kind: 'paper',
    name: { en: 'Address', de: 'Adresse' },
    sizeMm: [28, 89],
    ppd: { pageSize: [79, 252], imageableArea: [4.32, 4.32, 76.08, 235.44] },
  },
  {
    // 99012 Large Address. lw450dl.ppd:200 *PageSize w102h252.1, :330 *ImageableArea w102h252.1
    id: 'paper-36x89',
    kind: 'paper',
    name: { en: 'Large address', de: 'Adresse (groß)' },
    sizeMm: [36, 89],
    ppd: { pageSize: [102, 252], imageableArea: [4.32, 4.32, 98.40, 234.96] },
  },
  {
    // 11352 Return Address Int. lw450dl.ppd:151 *PageSize w72h154, :281 *ImageableArea w72h154
    id: 'paper-25x54',
    kind: 'paper',
    name: { en: 'Return address', de: 'Absender' },
    sizeMm: [25, 54],
    ppd: { pageSize: [72, 154], imageableArea: [4.08, 4.32, 69.12, 146.64] },
  },
  {
    // 99014 Shipping. lw450dl.ppd:202 *PageSize w154h286.2, :332 *ImageableArea w154h286.2
    id: 'paper-54x101',
    kind: 'paper',
    name: { en: 'Shipping', de: 'Versand' },
    sizeMm: [54, 101],
    ppd: { pageSize: [154, 286], imageableArea: [4.32, 4.32, 150.24, 270.48] },
  },
  {
    // 30256 Shipping. lw450dl.ppd:159 *PageSize w167h288, :289 *ImageableArea w167h288
    id: 'paper-59x102',
    kind: 'paper',
    name: { en: 'Large shipping', de: 'Versand (groß)' },
    sizeMm: [59, 102],
    ppd: { pageSize: [167, 288], imageableArea: [4.08, 4.32, 163.68, 271.20] },
  },
  {
    // 99019 Large Lever Arch. lw450dl.ppd:208 *PageSize w167h539, :338 *ImageableArea w167h539
    id: 'paper-59x190',
    kind: 'paper',
    name: { en: 'Lever arch', de: 'Ordnerrücken' },
    sizeMm: [59, 190],
    ppd: { pageSize: [167, 539], imageableArea: [4.08, 4.32, 163.68, 522.72] },
  },
  {
    // 30374 Appointment Card (EU S0929100), non-adhesive. lw450dl.ppd:187 *PageSize w144h252, :317 *ImageableArea w144h252
    id: 'paper-51x89',
    kind: 'paper',
    name: { en: 'Appointment card', de: 'Bestell-/Visitenkarte' },
    sizeMm: [51, 89],
    ppd: { pageSize: [144, 252], imageableArea: [8.64, 4.32, 141.12, 225.12] },
  },
] as const satisfies readonly Media[];

/** The Media with this slug; throws for one the catalogue doesn't have. */
export function mediaById(id: string): Media {
  const found = MEDIA.find((media) => media.id === id);
  if (found === undefined) {
    throw new Error(`no Media ${id}`);
  }
  return found;
}

/** All 13 tape types, `*DymoTapeColor` 0–12 in lw450dt.ppd:566–578; German names from :581–593. */
export const TAPE_TYPES = [
  { id: 'black-on-white', escC: 0, name: { en: 'Black on White or Clear', de: 'Schwarz auf Weiß oder Transparent' } },
  { id: 'black-on-blue', escC: 1, name: { en: 'Black on Blue', de: 'Schwarz auf Blau' } },
  { id: 'black-on-red', escC: 2, name: { en: 'Black on Red', de: 'Schwarz auf Rot' } },
  { id: 'black-on-silver', escC: 3, name: { en: 'Black on Silver', de: 'Schwarz auf Silber' } },
  { id: 'black-on-yellow', escC: 4, name: { en: 'Black on Yellow', de: 'Schwarz auf Gelb' } },
  { id: 'black-on-gold', escC: 5, name: { en: 'Black on Gold', de: 'Schwarz auf Gold' } },
  { id: 'black-on-green', escC: 6, name: { en: 'Black on Green', de: 'Schwarz auf Grün' } },
  { id: 'black-on-fluorescent-green', escC: 7, name: { en: 'Black on Fluorescent Green', de: 'Schwarz auf Fluo-Grün' } },
  { id: 'black-on-fluorescent-red', escC: 8, name: { en: 'Black on Fluorescent Red', de: 'Schwarz auf Fluo-Rot' } },
  { id: 'white-on-clear', escC: 9, name: { en: 'White on Clear', de: 'Weiß auf Transparent' } },
  { id: 'white-on-black', escC: 10, name: { en: 'White on Black', de: 'Weiß auf Schwarz' } },
  { id: 'blue-on-white', escC: 11, name: { en: 'Blue on White or Clear', de: 'Blau auf Weiß oder Transparent' } },
  { id: 'red-on-white', escC: 12, name: { en: 'Red on White or Clear', de: 'Rot auf Weiß oder Transparent' } },
] as const satisfies readonly TapeType[];
