import type { ReadonlySignal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { en } from '../i18n/en.ts';
import { firmwareVersion, needsConfirmation, versionCount } from '../updates/firmwareFile.ts';
import type { UpdateState } from '../updates/UpdateState.ts';
import type { PollResult } from '../workbench/PollResult.ts';
import { agoText } from './deviceTime.ts';
import { REPOSITORY_URL } from './repository.ts';

interface UpdatesSectionProps {
  updates: UpdateState;
  /** A job is waiting or running, or an update is: Install and Upload are locked. */
  busy: boolean;
  /** The latest status poll: the running Version and the cached update check. */
  poll: ReadonlySignal<PollResult>;
  /** This page's own Version, until a poll tells the device's. */
  version: string;
}

/** A file waiting for the downgrade or same-Version confirmation. */
type Pending = { readonly bytes: Uint8Array<ArrayBuffer>; readonly version: string };

/** An API code as its message key, or the generic one for a code the UI doesn't know. */
function codeKey(code: string): MessageKey {
  // The shared code speaks of labels; for a firmware file it means the file.
  if (code === 'too-large') {
    return 'updates.tooLarge';
  }
  return code in en ? (code as MessageKey) : 'unknown-error';
}

/**
 * Settings → Updates: the running Version, the latest release linked to its GitHub page, Install when it is
 * newer, Upload firmware file (any Version; an older or the same one after a confirmation), and when the device
 * last checked, with Check now. It never installs anything by itself.
 */
export function UpdatesSection({ updates, busy, poll, version }: UpdatesSectionProps) {
  const t = useI18n();
  const [error, setError] = useState<MessageKey | null>(null);
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  const status = poll.value.kind === 'ok' ? poll.value.status : null;
  const running = status?.version ?? version;
  const update = status?.update ?? { available: false, latest: null, checkedAgoS: null };
  const lastFailure = status?.ota.error ?? null;

  const settle = (code: string | null) => {
    setError(code === null ? null : codeKey(code));
  };

  const checkNow = async () => {
    setChecking(true);
    settle(await updates.check());
    setChecking(false);
  };

  const install = async () => {
    settle(await updates.install());
  };

  const send = async (bytes: Uint8Array<ArrayBuffer>) => {
    setPending(null);
    settle(await updates.uploadFirmware(bytes));
  };

  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // The same file can be picked again after a Cancel.
    input.value = '';
    if (file === undefined) {
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fileVersion = firmwareVersion(bytes);
    if (fileVersion === null) {
      // The device would refuse it after its first bytes; sending megabytes for that only to lose the reply.
      settle('ota-wrong-image');
      return;
    }
    if (needsConfirmation(fileVersion, running)) {
      setPending({ bytes, version: fileVersion });
      return;
    }
    await send(bytes);
  };

  return (
    <section class="settings-section" aria-labelledby="settings-updates">
      <h3 id="settings-updates" class="with-dot">
        {t.t('settings.updates')}
        {update.available && <span class="section-dot" role="img" aria-label={t.t('settings.updateAvailable')} />}
      </h3>
      <dl class="facts">
        <dt>{t.t('updates.running')}</dt>
        <dd class="mono">{running}</dd>
        <dt>{t.t('updates.latest')}</dt>
        <dd>
          {update.latest !== null ? (
            <a class="mono" href={`${REPOSITORY_URL}/releases/tag/v${update.latest}`} target="_blank" rel="noopener noreferrer">
              {update.latest}
            </a>
          ) : (
            t.t(update.checkedAgoS === null ? 'updates.notChecked' : 'updates.noRelease')
          )}
        </dd>
      </dl>
      <div class="updates-row">
        {update.checkedAgoS !== null && <span class="caption">{t.t('updates.checked', { ago: agoText(update.checkedAgoS, t.language) })}</span>}
        <button type="button" class="btn" disabled={checking} onClick={() => void checkNow()}>
          {t.t('updates.checkNow')}
        </button>
      </div>
      {update.available && update.latest !== null && (
        <button type="button" class="btn" disabled={busy} onClick={() => void install()}>
          {t.t('updates.install', { version: update.latest })}
        </button>
      )}
      <label class={`btn file-picker${busy ? ' disabled' : ''}`}>
        {t.t('updates.upload')}
        <input type="file" accept=".bin,application/octet-stream" disabled={busy} onChange={(event) => void pick(event.currentTarget)} />
      </label>
      {busy && <p class="caption">{t.t('settings.busyLocked')}</p>}
      {error !== null && (
        <p class="settings-error" role="alert">
          {t.t(error)}
        </p>
      )}
      {error === null && lastFailure !== null && (
        <p class="settings-error" role="alert">
          {t.t('updates.failed', { reason: t.t(codeKey(lastFailure)) })}
        </p>
      )}
      {pending !== null && (
        <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="update-confirm-text">
          <p id="update-confirm-text">
            {t.t(versionCount(pending.version) === versionCount(running) ? 'updates.confirmSame' : 'updates.confirmOlder', {
              file: pending.version,
              running,
            })}
          </p>
          <div class="confirm-actions">
            <button type="button" class="btn" onClick={() => setPending(null)}>
              {t.t('settings.cancel')}
            </button>
            <button type="button" class="btn danger" disabled={busy} onClick={() => void send(pending.bytes)}>
              {t.t('updates.confirmInstall')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
