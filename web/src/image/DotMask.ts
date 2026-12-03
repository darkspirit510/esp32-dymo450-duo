/** An image as printer dots: one byte per dot, row-major, 1 black and 0 white. */
export interface DotMask {
  readonly width: number;
  readonly height: number;
  readonly dots: Uint8Array;
  isBlack(x: number, y: number): boolean;
}
