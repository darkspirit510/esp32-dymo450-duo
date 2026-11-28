import type { en } from './en.ts';
import type { PluralMessage } from './PluralMessage.ts';

export type MessageKey = keyof typeof en;

/**
 * A language module: exactly the keys of `en.ts`, plural where English is plural.
 * A missing or misspelled key fails the build.
 */
export type Messages = { readonly [K in MessageKey]: (typeof en)[K] extends string ? string : PluralMessage };
