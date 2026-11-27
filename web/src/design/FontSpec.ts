import type { FontFamily } from './FontFamily.ts';

/** The face a line is measured and drawn in. Underline doesn't change the metrics. */
export interface FontSpec {
  readonly family: FontFamily;
  readonly bold: boolean;
  readonly italic: boolean;
}
