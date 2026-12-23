/** An encoded 2D code as dark (`true`) and light modules, without its quiet zone. */
export interface ModuleMatrix {
  /** The QR version, 1–40. */
  readonly version: number;
  /** Modules on each side. */
  readonly size: number;
  /** `size` rows of `size` modules, top to bottom, left to right. */
  readonly modules: readonly (readonly boolean[])[];
}
