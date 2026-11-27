/** A UI name per language. English is required; a missing language falls back to it. */
export interface LocalizedName {
  readonly en: string;
  readonly de?: string;
}
