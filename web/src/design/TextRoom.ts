/** Where the label-level layout gives a Text room, in mm (see `Layout` for the axes). */
export interface TextRoom {
  /** The box along the Media, `[x0, x1]`: the text is aligned in it and clipped to it. */
  readonly frame: readonly [number, number];
  /** The box across the Media, `[y0, y1]`. */
  readonly band: readonly [number, number];
  /** How wide Fit and Shrink to fit may make the text: `Infinity` when the width isn't limited (Auto length tape). */
  readonly fitWidth: number;
}
