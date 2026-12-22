/**
 * An Element's box in mm, from the top-left of the whole Media in print orientation: `x` along the Media
 * from its leading edge, `y` across it. Snapping to dots happens only when the raster is drawn.
 */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
