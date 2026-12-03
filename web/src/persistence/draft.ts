import { FIT_MODES, HORIZONTAL_ALIGNS, TAPE_LENGTH_MODES, VERTICAL_ALIGNS, type Design } from '../design/Design.ts';
import { FONT_FAMILIES } from '../design/FontFamily.ts';
import { FONT_SIZES_PT } from '../design/fontSizes.ts';
import { NEW_DESIGN } from '../design/newDesign.ts';
import { TAPE_MAX_MM, TAPE_MIN_MM } from '../design/FitModel.ts';

/*
 * The Draft: the Design as one versioned localStorage value, without Media or Tape type
 * (those come from Last printed Media) and without its Image (kept for the session only). Bad JSON or an unknown version discards it; in a valid
 * Draft each field no longer valid falls back to its own default and the rest is kept.
 */
const DRAFT_VERSION = 1;

export function serializeDraft(design: Design): string {
  const { image: _image, ...kept } = design;
  return JSON.stringify({ version: DRAFT_VERSION, ...kept });
}

export function parseDraft(json: string | null): Design {
  if (json === null) {
    return NEW_DESIGN;
  }
  let stored: unknown;
  try {
    stored = JSON.parse(json);
  } catch {
    return NEW_DESIGN;
  }
  if (!isRecord(stored) || stored['version'] !== DRAFT_VERSION) {
    return NEW_DESIGN;
  }
  const tapeLength = isRecord(stored['tapeLength']) ? stored['tapeLength'] : {};
  const fixedCm = tapeLength['fixedCm'];
  return {
    text: typeof stored['text'] === 'string' ? stored['text'] : NEW_DESIGN.text,
    font: oneOf(stored['font'], FONT_FAMILIES, NEW_DESIGN.font),
    bold: typeof stored['bold'] === 'boolean' ? stored['bold'] : NEW_DESIGN.bold,
    italic: typeof stored['italic'] === 'boolean' ? stored['italic'] : NEW_DESIGN.italic,
    underline: typeof stored['underline'] === 'boolean' ? stored['underline'] : NEW_DESIGN.underline,
    sizePt: oneOf(stored['sizePt'], FONT_SIZES_PT, NEW_DESIGN.sizePt),
    fit: oneOf(stored['fit'], FIT_MODES, NEW_DESIGN.fit),
    horizontalAlign: oneOf(stored['horizontalAlign'], HORIZONTAL_ALIGNS, NEW_DESIGN.horizontalAlign),
    verticalAlign: oneOf(stored['verticalAlign'], VERTICAL_ALIGNS, NEW_DESIGN.verticalAlign),
    tapeLength: {
      mode: oneOf(tapeLength['mode'], TAPE_LENGTH_MODES, NEW_DESIGN.tapeLength.mode),
      fixedCm:
        typeof fixedCm === 'number' && fixedCm >= TAPE_MIN_MM / 10 && fixedCm <= TAPE_MAX_MM / 10
          ? fixedCm
          : NEW_DESIGN.tapeLength.fixedCm,
    },
    image: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}
