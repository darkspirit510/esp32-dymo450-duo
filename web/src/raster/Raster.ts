/**
 * A 1-bit label image in the order the printer feeds it: row 0 is the first row fed,
 * and within a row dot 0 is the leftmost dot on the print head.
 */
export class Raster {
  private constructor(
    /** Dots per row, across the print head. */
    readonly width: number,
    readonly rows: number,
    /** One byte per dot, row-major: 1 black, 0 white. */
    private readonly dots: Uint8Array,
  ) {}

  static blank(width: number, rows: number): Raster {
    return new Raster(width, rows, new Uint8Array(width * rows));
  }

  get bytesPerRow(): number {
    return Math.ceil(this.width / 8);
  }

  isBlack(row: number, dot: number): boolean {
    return this.dots[row * this.width + dot] === 1;
  }

  setBlack(row: number, dot: number): void {
    this.dots[row * this.width + dot] = 1;
  }

  /**
   * The `POST /api/print` body: `bytesPerRow × rows` bytes, row 0 first; within a row bytes go
   * left to right and bit 7 is the leftmost dot; 1 = black. The last byte of a row is padded white.
   */
  packRows(): Uint8Array {
    const bytesPerRow = this.bytesPerRow;
    const packed = new Uint8Array(bytesPerRow * this.rows);
    for (let row = 0; row < this.rows; row++) {
      for (let dot = 0; dot < this.width; dot++) {
        if (this.isBlack(row, dot)) {
          const index = row * bytesPerRow + (dot >> 3);
          packed[index] = (packed[index] ?? 0) | (0x80 >> (dot & 7));
        }
      }
    }
    return packed;
  }

  /** A binary (P4) PBM. Its pixel data is byte for byte the packed rows, since P4 uses the same layout. */
  toPbm(): Uint8Array {
    const header = new TextEncoder().encode(`P4\n${this.width} ${this.rows}\n`);
    const packed = this.packRows();
    const pbm = new Uint8Array(header.length + packed.length);
    pbm.set(header);
    pbm.set(packed, header.length);
    return pbm;
  }
}
