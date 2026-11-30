import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError } from '../api/ApiError.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { Diagnostics } from '../api/Diagnostics.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import type { Translator } from '../i18n/Translator.ts';
import { en } from '../i18n/en.ts';
import type { PollResult } from '../workbench/PollResult.ts';
import { copyText } from './copyText.ts';
import { deviceTimeText, uptimeParts, type DeviceClock } from './deviceTime.ts';
import { jobStateKey, logLevelKey, resetReasonKey } from './diagnosticsText.ts';
import { EMPTY_LOG, logText, nextLog, type LogView } from './logView.ts';
import { saveFile } from './saveFile.ts';

interface DiagnosticsViewProps {
  api: DeviceApi;
  /** A job is waiting or running: only the last-job download is locked. */
  busy: boolean;
  /** The latest status poll, whose time and uptime turn device timestamps into times. */
  poll: ReadonlySignal<PollResult>;
  /** How often the Device log and Job history are read while the view is open. */
  pollMs: number;
  onBack: () => void;
}

type Load = { readonly kind: 'loading' } | { readonly kind: 'failed' } | { readonly kind: 'ok'; readonly diagnostics: Diagnostics };

/**
 * Settings → Diagnostics, a full-height sub-view: this boot's reset reason and uptime, the Job history, the
 * Device log (read every `pollMs` only while open, cleared when the device restarted), Verbose logging, and
 * Copy log, Download log and Download last print job. Log lines stay in the firmware's English.
 */
export function DiagnosticsView({ api, busy, poll, pollMs, onBack }: DiagnosticsViewProps) {
  const t = useI18n();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [log, setLog] = useState<LogView>(EMPTY_LOG);
  const [copied, setCopied] = useState(false);
  const [jobProblem, setJobProblem] = useState<MessageKey | null>(null);
  const logBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current = EMPTY_LOG;
    const read = async () => {
      try {
        const [diagnostics, page] = await Promise.all([api.diagnostics(), api.logs(current.after)]);
        let next = nextLog(current, page);
        if (next.bootId !== current.bootId && current.bootId !== null) {
          // The device restarted: its log starts again at the first line.
          next = nextLog(next, await api.logs(0));
        }
        if (!stopped) {
          current = next;
          setLog(next);
          setLoad({ kind: 'ok', diagnostics });
        }
      } catch {
        if (!stopped) {
          setLoad((previous) => (previous.kind === 'ok' ? previous : { kind: 'failed' }));
        }
      }
      if (!stopped) {
        timer = setTimeout(() => void read(), pollMs);
      }
    };
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [api, pollMs]);

  useEffect(() => {
    // Newest at the bottom, kept in view.
    const box = logBox.current;
    if (box !== null) {
      box.scrollTop = box.scrollHeight;
    }
  }, [log.entries.length]);

  const status = poll.value;
  const clock: DeviceClock | null = status.kind === 'ok' ? { time: status.status.time, uptimeMs: status.status.uptimeMs } : null;
  const time = (uptimeMs: number) => deviceTimeText(uptimeMs, clock, t.language);

  const setVerbose = async (verbose: boolean) => {
    try {
      await api.setVerbose(verbose);
      setLoad((previous) => (previous.kind === 'ok' ? { kind: 'ok', diagnostics: { ...previous.diagnostics, verbose } } : previous));
    } catch {
      // The next read shows what the device has.
    }
  };

  const copyLog = async () => {
    setCopied(false);
    if (await copyText(logText(log.entries, time))) {
      setCopied(true);
    }
  };

  const downloadLog = () => {
    saveFile(`dymo-log-${log.bootId ?? 'device'}.txt`, new Blob([logText(log.entries, time)], { type: 'text/plain' }));
  };

  const downloadLastJob = async () => {
    setJobProblem(null);
    try {
      const job = await api.lastJob();
      saveFile(job.fileName, job.bytes);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'unknown-error';
      setJobProblem(code in en ? (code as MessageKey) : 'unknown-error');
    }
  };

  return (
    <section class="settings-section diagnostics" aria-labelledby="diagnostics-title">
      <div class="diagnostics-head">
        <button type="button" class="btn" onClick={onBack} aria-label={t.t('diagnostics.back')}>
          ‹
        </button>
        <h3 id="diagnostics-title">{t.t('diagnostics.title')}</h3>
      </div>
      {load.kind === 'loading' && <p class="caption">{t.t('diagnostics.loading')}</p>}
      {load.kind === 'failed' && <p class="caption">{t.t('diagnostics.offline')}</p>}
      {load.kind === 'ok' && (
        <>
          <dl class="facts">
            <dt>{t.t('diagnostics.resetReason')}</dt>
            <dd>{t.t(resetReasonKey(load.diagnostics.resetReason))}</dd>
            <dt>{t.t('diagnostics.uptime')}</dt>
            <dd>{uptimeText(t, load.diagnostics.uptimeMs)}</dd>
          </dl>

          <h4 class="caption">{t.t('diagnostics.jobs')}</h4>
          {load.diagnostics.jobs.length === 0 ? (
            <p class="caption">{t.t('diagnostics.noJobs')}</p>
          ) : (
            <div class="diagnostics-table">
              <table aria-label={t.t('diagnostics.jobs')}>
                <thead>
                  <tr>
                    <th scope="col">{t.t('diagnostics.jobTime')}</th>
                    <th scope="col">{t.t('diagnostics.jobId')}</th>
                    <th scope="col">{t.t('diagnostics.jobMedia')}</th>
                    <th scope="col">{t.t('diagnostics.jobCopies')}</th>
                    <th scope="col">{t.t('diagnostics.jobResult')}</th>
                  </tr>
                </thead>
                <tbody>
                  {load.diagnostics.jobs.map((job) => (
                    <tr key={job.id}>
                      <td>{time(job.uptimeMs)}</td>
                      <td class="mono">{job.id}</td>
                      <td class="mono">{job.media}</td>
                      <td>{t.t('diagnostics.jobCopiesValue', { sent: job.copiesSent, count: job.copies })}</td>
                      <td>
                        {t.t(jobStateKey(job.state))}
                        {job.error !== null && ` · ${t.code(job.error)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 class="caption">{t.t('diagnostics.log')}</h4>
          <label class="choice">
            <input type="checkbox" checked={load.diagnostics.verbose} onChange={(event) => void setVerbose(event.currentTarget.checked)} />
            {t.t('diagnostics.verbose')}
          </label>
          <div class="device-log" ref={logBox}>
            {log.discarded && <p class="caption">{t.t('diagnostics.dropped')}</p>}
            {log.entries.length === 0 ? (
              <p class="caption">{t.t('diagnostics.logEmpty')}</p>
            ) : (
              // Two lines per entry, so the message gets the whole width; Copy and Download stay one line each.
              <ol class="mono" aria-label={t.t('diagnostics.log')}>
                {log.entries.map((entry) => (
                  <li key={entry.seq} class={`level-${entry.level}`}>
                    <span class="log-head">
                      <span>{time(entry.uptimeMs)}</span>
                      <span>{t.t(logLevelKey(entry.level))}</span>
                      <span>{entry.tag}</span>
                    </span>
                    <span class="log-msg">{entry.msg}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div class="diagnostics-actions">
            <button type="button" class="btn" onClick={() => void copyLog()}>
              {t.t('diagnostics.copyLog')}
            </button>
            <button type="button" class="btn" onClick={downloadLog}>
              {t.t('diagnostics.downloadLog')}
            </button>
            <button type="button" class="btn" disabled={busy} onClick={() => void downloadLastJob()}>
              {t.t('diagnostics.downloadLastJob')}
            </button>
          </div>
          {copied && <p role="status">{t.t('diagnostics.copied')}</p>}
          {busy && <p class="caption">{t.t('settings.busyLocked')}</p>}
          {jobProblem !== null && (
            <p class="settings-error" role="alert">
              {t.t(jobProblem)}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function uptimeText(t: Translator, uptimeMs: number): string {
  const { days, hours, minutes } = uptimeParts(uptimeMs);
  if (days > 0) {
    return t.t('diagnostics.uptimeDays', { days, hours });
  }
  if (hours > 0) {
    return t.t('diagnostics.uptimeHours', { hours, minutes });
  }
  return t.t('diagnostics.uptimeMinutes', { minutes });
}
