import type { LocalizedName } from '../media/LocalizedName.ts';
import type { TemplateField } from './TemplateField.ts';

/** A predefined arrangement of Fields from the built-in catalogue. Read-only: editing the Design never changes it. */
export interface Template {
  /** A stable slug, never renamed, e.g. `paper-54x101-filament-spools`. */
  readonly id: string;
  readonly name: LocalizedName;
  /** The one Media id its boxes are drawn for; `null` only for *Text*, which every Media has. */
  readonly media: string | null;
  /** In list order: reading order, which is also the Tab order. */
  readonly fields: readonly TemplateField[];
}
