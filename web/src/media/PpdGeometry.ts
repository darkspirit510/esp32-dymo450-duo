/**
 * Geometry kept verbatim from DYMO's PPD, in points (1/72 in).
 * x runs across the Media, y along the feed.
 */
export interface PpdGeometry {
  /** `*PageSize`: `[width across, length along]`. */
  readonly pageSize: readonly [number, number];
  /** `*ImageableArea`: `[x0, y0, x1, y1]`. */
  readonly imageableArea: readonly [number, number, number, number];
}
