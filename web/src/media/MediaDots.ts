/** A Media's PPD geometry in printer dots. */
export interface MediaDots {
  /** 300 on the Label printer, 180 on the Tape printer. */
  readonly dpi: 300 | 180;
  /** Where the printable band starts across the Media. */
  readonly bandStart: number;
  /** The printable band across the Media. */
  readonly band: number;
  /** Paper only: the label's page length along the feed. Tape length comes from the Design. */
  readonly pageLength?: number;
}
