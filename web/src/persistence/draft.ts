import { ERROR_CORRECTIONS, SYMBOLOGIES, type BarcodeElement } from '../design/BarcodeElement.ts';
import type { Box } from '../design/Box.ts';
import { FIT_MODES, HORIZONTAL_ALIGNS, TAPE_LENGTH_MODES, VERTICAL_ALIGNS, type Design, type TapeLength } from '../design/Design.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import type { FieldRef } from '../design/FieldRef.ts';
import { TAPE_MAX_MM, TAPE_MIN_MM } from '../design/FitModel.ts';
import { FONT_FAMILIES } from '../design/FontFamily.ts';
import { freeElementId } from '../design/freeElementId.ts';
import { FONT_SIZES_PT } from '../design/fontSizes.ts';
import type { ImageElement } from '../design/ImageElement.ts';
import { LINE_ORIENTATIONS, LINE_STYLES, type LineElement } from '../design/LineElement.ts';
import { followMedia, freshDesign, NEW_TAPE_LENGTH, NEW_TEXT_FORMAT, textTemplateText, type TextFormat } from '../design/newDesign.ts';
import type { TextElement } from '../design/TextElement.ts';
import { MEDIA } from '../media/catalogue.ts';
import { fieldBase, followField } from '../templates/fieldBase.ts';
import type { Media } from '../media/Media.ts';
import type { RestoredDraft } from './RestoredDraft.ts';

/*
 * The Draft: the Design's Elements, the tape length setting and the Media it was made for, as one versioned
 * localStorage value. Pictures, the Tape type, the selection and warnings are not kept.
 *
 * Damage drops one Element, never the whole Draft: bad JSON, an unknown version or `elements` that isn't a
 * list give a fresh Design; an Element of an unknown kind or symbology, or with a bad box, is dropped; any
 * other bad field falls back to its own default; missing and duplicate ids get new ones. A v1 Draft (one text
 * block, no Media) becomes the *Text* Template with its text and formatting. Each Field also stores its catalogue
 * base, so a later catalogue change reaches it on restore wherever the user left it unchanged (`fieldBase.ts`).
 */
const DRAFT_VERSION = 2;
const V1 = 1;

export function serializeDraft(design: Design, media: Media): string {
  return JSON.stringify({ version: DRAFT_VERSION, media: media.id, tapeLength: design.tapeLength, elements: design.elements.map((element) => stored(element, media)) });
}

/** An Element as the Draft keeps it: without its picture, a Field with the catalogue's values today as its base. */
function stored(element: DesignElement, media: Media): DesignElement & { base?: Record<string, unknown> } {
  const slot = withoutPicture(element);
  const base = fieldBase(element, media.id);
  return base === undefined ? slot : { ...slot, base };
}

/** An Image as the empty slot the Draft keeps; other Elements as they are. */
function withoutPicture(element: DesignElement): DesignElement {
  if (element.kind !== 'image' || element.picture === undefined) {
    return element;
  }
  const { picture: _session, ...slot } = element;
  return slot;
}

/** The stored Draft, or `current`'s fresh Design. A v1 Draft, and a single Text whose Media is gone, take `current`. */
export function parseDraft(json: string | null, current: Media): RestoredDraft {
  const fresh: RestoredDraft = { mediaId: current.id, design: freshDesign(current) };
  if (json === null) {
    return fresh;
  }
  let stored: unknown;
  try {
    stored = JSON.parse(json);
  } catch {
    return fresh;
  }
  if (!isRecord(stored)) {
    return fresh;
  }
  if (stored['version'] === V1) {
    return { mediaId: current.id, design: { elements: [textTemplateText('e1', textFormat(stored), current)], tapeLength: tapeLength(stored['tapeLength']) } };
  }
  const elements = stored['elements'];
  if (stored['version'] !== DRAFT_VERSION || !Array.isArray(elements)) {
    return fresh;
  }
  const media = MEDIA.find((known) => known.id === stored['media']);
  const restored = elements.map((raw: unknown) => {
    const kept = element(raw);
    return kept === null || media === undefined || !isRecord(raw) ? kept : followField(kept, media.id, raw['base']);
  });
  const design: Design = { elements: withIds(restored.filter((kept) => kept !== null)), tapeLength: tapeLength(stored['tapeLength']) };
  if (media !== undefined) {
    return { mediaId: media.id, design };
  }
  const followed = followMedia(design, current);
  return followed === design ? fresh : { mediaId: current.id, design: followed };
}

/** An Element with `id: ''` where the stored one is unusable, or `null` when the Element is dropped. */
function element(stored: unknown): DesignElement | null {
  if (!isRecord(stored)) {
    return null;
  }
  const kind = stored['kind'];
  const box = stored['box'] === null && kind === 'text' ? null : boxOf(stored['box']);
  if (box === undefined) {
    return null;
  }
  const field = fieldOf(stored['field']);
  const base = {
    id: typeof stored['id'] === 'string' ? stored['id'] : '',
    locked: booleanOr(stored['locked'], false),
    ...(field === null ? {} : { field }),
  };
  if (kind === 'text') {
    // `null` is an untouched prefill, drawn from the Template catalogue.
    const text = stored['text'] === null ? { text: null } : {};
    return { ...base, kind, box, ...textFormat(stored), ...text, autoWidth: booleanOr(stored['autoWidth'], false) } satisfies TextElement;
  }
  if (box === null) {
    return null;
  }
  if (kind === 'image') {
    return { ...base, kind, box, photo: booleanOr(stored['photo'], false) } satisfies ImageElement;
  }
  if (kind === 'line') {
    return {
      ...base,
      kind,
      box,
      orientation: oneOf(stored['orientation'], LINE_ORIENTATIONS, 'horizontal'),
      style: oneOf(stored['style'], LINE_STYLES, 'solid'),
    } satisfies LineElement;
  }
  if (kind === 'barcode') {
    const symbology = stored['symbology'];
    if (!SYMBOLOGIES.includes(symbology as BarcodeElement['symbology'])) {
      return null;
    }
    const options = isRecord(stored['options']) ? stored['options'] : {};
    // A QR code's box is always square: its shorter side, from its top-left corner.
    const side = Math.min(box.w, box.h);
    return {
      ...base,
      kind,
      box: { ...box, w: side, h: side },
      symbology: symbology as BarcodeElement['symbology'],
      data: typeof stored['data'] === 'string' ? stored['data'] : '',
      options: { errorCorrection: oneOf(options['errorCorrection'], ERROR_CORRECTIONS, 'M') },
    } satisfies BarcodeElement;
  }
  return null;
}

/** A Text's formatting as v1 stored it at the top level and v2 per Element; each bad field takes its default. */
function textFormat(stored: Record<string, unknown>): TextFormat {
  return {
    text: typeof stored['text'] === 'string' ? stored['text'] : NEW_TEXT_FORMAT.text,
    font: oneOf(stored['font'], FONT_FAMILIES, NEW_TEXT_FORMAT.font),
    bold: booleanOr(stored['bold'], NEW_TEXT_FORMAT.bold),
    italic: booleanOr(stored['italic'], NEW_TEXT_FORMAT.italic),
    underline: booleanOr(stored['underline'], NEW_TEXT_FORMAT.underline),
    sizePt: oneOf(stored['sizePt'], FONT_SIZES_PT, NEW_TEXT_FORMAT.sizePt),
    fit: oneOf(stored['fit'], FIT_MODES, NEW_TEXT_FORMAT.fit),
    horizontalAlign: oneOf(stored['horizontalAlign'], HORIZONTAL_ALIGNS, NEW_TEXT_FORMAT.horizontalAlign),
    verticalAlign: oneOf(stored['verticalAlign'], VERTICAL_ALIGNS, NEW_TEXT_FORMAT.verticalAlign),
    invert: booleanOr(stored['invert'], NEW_TEXT_FORMAT.invert),
  };
}

function tapeLength(stored: unknown): TapeLength {
  const record = isRecord(stored) ? stored : {};
  const fixedCm = record['fixedCm'];
  return {
    mode: oneOf(record['mode'], TAPE_LENGTH_MODES, NEW_TAPE_LENGTH.mode),
    fixedCm: typeof fixedCm === 'number' && fixedCm >= TAPE_MIN_MM / 10 && fixedCm <= TAPE_MAX_MM / 10 ? fixedCm : NEW_TAPE_LENGTH.fixedCm,
  };
}

/** Four finite numbers with both sides above 0, or `undefined`. Outside the Printable area is fine. */
function boxOf(stored: unknown): Box | undefined {
  if (!isRecord(stored)) {
    return undefined;
  }
  const [x, y, w, h] = [stored['x'], stored['y'], stored['w'], stored['h']];
  if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) {
    return undefined;
  }
  return { x, y, w, h };
}

/** A Template id and key; it is kept even when that Template no longer exists. */
function fieldOf(stored: unknown): FieldRef | null {
  if (!isRecord(stored) || typeof stored['template'] !== 'string' || typeof stored['key'] !== 'string') {
    return null;
  }
  return { template: stored['template'], key: stored['key'] };
}

/** The first Element with an id keeps it; a missing or repeated id becomes the lowest free `e<n>`. */
function withIds(elements: readonly DesignElement[]): DesignElement[] {
  const kept = new Set<string>();
  const keeps = elements.map((element) => {
    if (element.id === '' || kept.has(element.id)) {
      return false;
    }
    kept.add(element.id);
    return true;
  });
  return elements.map((element, i) => {
    if (keeps[i] === true) {
      return element;
    }
    const id = freeElementId(kept);
    kept.add(id);
    return { ...element, id };
  });
}

function isFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}
