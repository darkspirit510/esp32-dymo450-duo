/** The `printer` parameter: which half of the 450 Duo. */
export type PrinterKind = 'tape' | 'label';

export type JobState = 'sending' | 'waiting-for-media' | 'done' | 'failed' | 'cancelled';

/** A Print job as `GET /api/status` reports it. */
export interface Job {
  /** `<bootId>-<n>` */
  readonly id: string;
  readonly printer: PrinterKind;
  readonly media: string;
  readonly state: JobState;
  readonly copies: number;
  readonly copiesSent: number;
  /** An error code when `failed`, else `null`. */
  readonly error: string | null;
}
