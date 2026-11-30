/** One Media's Calibration offset in whole dots of its printer, as `GET /api/calibration` lists it. */
export interface CalibrationOffset {
  /** Across the Media; positive moves the print towards the side the Test pattern marks "+". */
  readonly across: number;
  /** Along the feed, paper only; positive moves the print away from the leading edge. */
  readonly along: number;
}
