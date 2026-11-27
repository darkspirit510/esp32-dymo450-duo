/** Which printer dots a Media's raster covers. All values are in dots of `dpi`. */
export interface RasterGeometry {
  readonly dpi: 300 | 180;
  /** Where the raster starts across the Media: the printable band's first dot. */
  readonly acrossStart: number;
  /** Dots per row: the printable band. */
  readonly width: number;
  /** Where row 0 sits along the Media, from its leading edge. */
  readonly alongStart: number;
  readonly rows: number;
}
