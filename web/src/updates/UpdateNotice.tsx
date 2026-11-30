import { useEffect, useRef } from 'preact/hooks';
import type { Status } from '../api/Status.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { versionCount } from './firmwareFile.ts';

interface UpdateNoticeProps {
  outcome: NonNullable<Status['lastUpdate']>;
  /** The Version running now. */
  running: string;
  onAcknowledge: () => void;
}

/** "Updated to 150", or "Update to 150 failed and was rolled back to 142", until OK. */
export function UpdateNotice({ outcome, running, onAcknowledge }: UpdateNoticeProps) {
  const t = useI18n();
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ok.current?.focus();
  }, []);
  const target = String(versionCount(outcome.version) ?? outcome.version);
  const text =
    outcome.result === 'ok'
      ? t.t('updates.updated', { version: target })
      : t.t('updates.rolledBack', { version: target, running: String(versionCount(running) ?? running) });
  return (
    <div class="modal-layer">
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="update-outcome">
        <h2 id="update-outcome">{text}</h2>
        <div class="modal-actions">
          <button type="button" class="btn" ref={ok} onClick={onAcknowledge}>
            {t.t('updates.ok')}
          </button>
        </div>
      </div>
    </div>
  );
}
