import type { Design } from '../design/Design.ts';

/** A Design restored from the Draft, with the Media it was made for. */
export interface RestoredDraft {
  /** A catalogue Media id. */
  readonly mediaId: string;
  readonly design: Design;
}
