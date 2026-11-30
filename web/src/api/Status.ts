import type { Job, PrinterKind } from './Job.ts';

export type TapeState = 'ready' | 'no-cassette' | 'not-checked';
export type LabelState = 'ready' | 'paper-out' | 'not-checked';

/** The `GET /api/status` reply, polled about every 1 s. */
export interface Status {
  /** `false` when the 450 Duo is unplugged or off. */
  readonly connected: boolean;
  /** The one printer whose status was read; the other is `not-checked`. */
  readonly checked: PrinterKind;
  readonly label: { readonly state: LabelState };
  readonly tape: { readonly state: TapeState };
  /** A job is waiting or sending, or an update runs. */
  readonly busy: boolean;
  /** The running or most recent job of this boot. */
  readonly job: Job | null;
  readonly version: string;
  readonly uptimeMs: number;
  /** Wall-clock UTC in epoch ms, `null` with no time source. */
  readonly time: number | null;
  readonly timeSource: 'none' | 'ntp' | 'browser';
  readonly update: { readonly available: boolean; readonly latest: string | null; readonly checkedAgoS: number | null };
  /** The running update; `error` is why the last one this boot failed, until the next starts. */
  readonly ota: {
    readonly state: 'idle' | 'downloading' | 'verifying' | 'restarting';
    readonly done: number;
    readonly total: number;
    readonly error: string | null;
  };
  readonly lastUpdate: { readonly result: 'ok' | 'rolled-back'; readonly version: string } | null;
}
