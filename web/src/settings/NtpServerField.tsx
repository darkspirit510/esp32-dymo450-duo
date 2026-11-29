import { useState } from 'preact/hooks';
import { ApiError } from '../api/ApiError.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { DeviceInfo } from '../api/DeviceInfo.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { en } from '../i18n/en.ts';

interface NtpServerFieldProps {
  api: DeviceApi;
  ntp: DeviceInfo['ntp'];
}

/**
 * Settings → Device → NTP server: one hostname/IP field. Empty is Automatic, with the server in use as
 * placeholder. Saving restarts SNTP on the device; it is not locked while busy.
 */
export function NtpServerField({ api, ntp }: NtpServerFieldProps) {
  const t = useI18n();
  const [server, setServer] = useState(ntp.configured);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);

  const save = async (event: Event) => {
    event.preventDefault();
    const value = server.trim();
    setSaving(true);
    setProblem(null);
    setSaved(null);
    try {
      await api.setNtpServer(value);
      setServer(value);
      setSaved(value === '' ? (ntp.inUse ?? 'pool.ntp.org') : value);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'unknown-error';
      setProblem(code in en ? (code as MessageKey) : 'unknown-error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form class="hostname-form" onSubmit={save}>
      <label for="settings-ntp-server">{t.t('settings.ntpServer')}</label>
      <div class="hostname-row">
        <input
          id="settings-ntp-server"
          type="text"
          class="mono"
          value={server}
          placeholder={ntp.inUse ?? ''}
          maxLength={253}
          autocapitalize="none"
          autocorrect="off"
          spellcheck={false}
          onInput={(event) => setServer(event.currentTarget.value)}
        />
        <button type="submit" class="btn" disabled={saving}>
          {t.t('settings.ntpApply')}
        </button>
      </div>
      {server.trim() === '' && <span class="caption">{t.t('settings.ntpAutomatic')}</span>}
      {problem !== null && (
        <p class="settings-error" role="alert">
          {t.t(problem)}
        </p>
      )}
      {saved !== null && <p class="caption">{t.t('settings.ntpSaved', { server: saved })}</p>}
    </form>
  );
}
