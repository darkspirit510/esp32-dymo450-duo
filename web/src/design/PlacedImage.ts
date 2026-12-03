/** Where a Design's Image sits on a Media, in mm (see `Layout` for the axes), and its size in dots. */
export interface PlacedImage {
  /** Left edge along the Media. */
  readonly x: number;
  /** Top edge across the Media. */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** The size it is drawn at, in printer dots of the Media. */
  readonly widthDots: number;
  readonly heightDots: number;
  /** Wider than the frame: the part past it is not printed. */
  readonly clipped: boolean;
}
