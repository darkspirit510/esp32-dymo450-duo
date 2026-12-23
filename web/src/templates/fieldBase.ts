/*
 * How a Draft follows the Template catalogue: a Field's Element owns its content, the catalogue its box,
 * formatting and lock. The Draft stores the catalogue's values beside each Field (its base); on restore, a value
 * still equal to its base was never changed and takes the catalogue's value today, while one the user changed is
 * kept. Only Templates bound to the Draft's Media take part, so the *Text* Template never follows.
 */
import type { DesignElement } from '../design/DesignElement.ts';
import { templateById } from './catalogue.ts';
import type { FieldSeed } from './FieldSeed.ts';

/** What the user fills in: never the catalogue's. */
const CONTENT_KEYS: readonly string[] = ['kind', 'text', 'data'];

/** The catalogue values of a Field's Element on `mediaId`, without its content, or `undefined` when it has none. */
export function fieldBase(element: DesignElement, mediaId: string): Record<string, unknown> | undefined {
  const seed = seedOf(element, mediaId);
  if (seed === undefined) {
    return undefined;
  }
  return Object.fromEntries(Object.entries(seed).filter(([key]) => !CONTENT_KEYS.includes(key)));
}

/** `element` with each value still equal to `storedBase` replaced by the catalogue's value today. */
export function followField(element: DesignElement, mediaId: string, storedBase: unknown): DesignElement {
  const base = fieldBase(element, mediaId);
  if (base === undefined || !isRecord(storedBase)) {
    return element;
  }
  const own = element as unknown as Record<string, unknown>;
  const followed: Record<string, unknown> = { ...own };
  for (const [key, value] of Object.entries(base)) {
    if (sameValue(own[key], storedBase[key])) {
      followed[key] = value;
    }
  }
  return followed as unknown as DesignElement;
}

function seedOf(element: DesignElement, mediaId: string): FieldSeed | undefined {
  const field = element.field;
  if (field === undefined) {
    return undefined;
  }
  const template = templateById(field.template);
  if (template === undefined || template.media !== mediaId) {
    return undefined;
  }
  const seed = template.fields.find((candidate) => candidate.key === field.key)?.seed;
  return seed?.kind === element.kind ? seed : undefined;
}

/** Equal numbers, strings, booleans and `null`, or plain objects with equal values under the same keys. */
function sameValue(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) {
    return a === b;
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  return keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
