/** One line placed on the Media, in mm (see `Layout` for the axes). */
export interface LaidOutLine {
  readonly text: string;
  /** Left edge of the line along the Media. */
  readonly x: number;
  readonly width: number;
  /** Baseline across the Media. */
  readonly baseline: number;
}
