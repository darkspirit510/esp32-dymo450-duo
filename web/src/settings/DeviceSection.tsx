import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { ApiError } from '../api/ApiError.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import type { DeviceInfo } from '../api/DeviceInfo.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { en } from '../i18n/en.ts';
import type { Translator } from '../i18n/Translator.ts';
import type { PollResult } from '../workbench/PollResult.ts';
import { agoText } from './deviceTime.ts';
import { NtpServerField } from './NtpServerField.tsx';
import { setupNetworkName, signalBars } from './signalBars.ts';

interface DeviceSectionProps {
  api: DeviceApi;
  /** A job is waiting or running: hostname edits and Forget Wi-Fi are locked. */
  busy: boolean;
  /** The latest status poll, for the Time row's time source. */
  poll: ReadonlySignal<PollResult>;
}

type Load = { readonly kind: 'loading' } | { readonly kind: 'failed' } | { readonly kind: 'ok'; readonly info: DeviceInfo };

const BAR_GLYPHS = ['▂', '▄', '▆', '█'];

/** An API code as its message key, or the generic one for a code the UI doesn't know. */
function codeKey(error: unknown): MessageKey {
  const code = error instanceof ApiError ? error.code : 'unknown-error';
  return code in en ? (code as MessageKey) : 'unknown-error';
}

/**
 * Settings → Device, fetched each time the panel opens: the editable hostname, IP, Wi-Fi with its
 * signal, MAC, the NTP server, the read-only Time row, and Forget Wi-Fi behind a confirmation.
 */
export function DeviceSection({ api, busy, poll }: DeviceSectionProps) {
  const t = useI18n();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [hostname, setHostname] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [hostnameError, setHostnameError] = useState<MessageKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [forgotten, setForgotten] = useState(false);
  const [forgetError, setForgetError] = useState<MessageKey | null>(null);

  useEffect(() => {
    let current = true;
    api.device().then(
      (info) => {
        if (current) {
          setLoad({ kind: 'ok', info });
          setHostname(info.hostname);
        }
      },
      () => {
        if (current) {
          setLoad({ kind: 'failed' });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [api]);

  const saveHostname = async (event: Event) => {
    event.preventDefault();
    setSaving(true);
    setHostnameError(null);
    setSaved(null);
    try {
      await api.setHostname(hostname);
      setSaved(hostname);
    } catch (error) {
      setHostnameError(codeKey(error));
    } finally {
      setSaving(false);
    }
  };

  const forgetWifi = async () => {
    setConfirming(false);
    setForgetError(null);
    try {
      await api.forgetWifi();
      setForgotten(true);
    } catch (error) {
      setForgetError(codeKey(error));
    }
  };

  const locked = busy || forgotten;
  return (
    <section class="settings-section" aria-labelledby="settings-device">
      <h3 id="settings-device">{t.t('settings.device')}</h3>
      {load.kind === 'loading' && <p class="caption">{t.t('settings.deviceLoading')}</p>}
      {load.kind === 'failed' && <p class="caption">{t.t('settings.deviceOffline')}</p>}
      {load.kind === 'ok' && (
        <>
          <form class="hostname-form" onSubmit={saveHostname}>
            <label for="settings-hostname">{t.t('settings.hostname')}</label>
            <div class="hostname-row">
              <input
                id="settings-hostname"
                type="text"
                class="mono"
                value={hostname}
                maxLength={63}
                autocapitalize="none"
                autocorrect="off"
                spellcheck={false}
                disabled={locked}
                onInput={(event) => setHostname(event.currentTarget.value)}
              />
              <span class="caption">.local</span>
              <button type="submit" class="btn" disabled={locked || saving}>
                {t.t('settings.hostnameSave')}
              </button>
            </div>
          </form>
          {hostnameError !== null && (
            <p class="settings-error" role="alert">
              {t.t(hostnameError)}
            </p>
          )}
          {saved !== null && (
            <p class="caption">
              {t.t('settings.hostnameSaved')}{' '}
              <a href={`http://${saved}.local/`}>{`http://${saved}.local`}</a>
            </p>
          )}
          <dl class="facts">
            <dt>{t.t('settings.ip')}</dt>
            <dd class="mono">{load.info.ip ?? t.t('settings.notConnected')}</dd>
            <dt>{t.t('settings.wifi')}</dt>
            <dd>
              {load.info.ssid === null ? (
                t.t('settings.notConnected')
              ) : (
                <>
                  <span>{load.info.ssid}</span> <SignalStrength rssi={load.info.rssi} />
                </>
              )}
            </dd>
            <dt>{t.t('settings.mac')}</dt>
            <dd class="mono">{load.info.mac}</dd>
            <dt>{t.t('settings.time')}</dt>
            <dd>{timeText(t, poll.value, load.info.ntp)}</dd>
          </dl>
          <NtpServerField api={api} ntp={load.info.ntp} />
          {busy && <p class="caption">{t.t('settings.busyLocked')}</p>}
          {forgotten ? (
            <p role="status">{t.t('settings.forgetWifiDone', { network: setupNetworkName(load.info.mac) })}</p>
          ) : (
            <button type="button" class="btn danger" disabled={locked} onClick={() => setConfirming(true)}>
              {t.t('settings.forgetWifi')}
            </button>
          )}
          {forgetError !== null && (
            <p class="settings-error" role="alert">
              {t.t(forgetError)}
            </p>
          )}
          {confirming && (
            <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="forget-wifi-text">
              <p id="forget-wifi-text">{t.t('settings.forgetWifiConfirm', { network: setupNetworkName(load.info.mac) })}</p>
              <div class="confirm-actions">
                <button type="button" class="btn" onClick={() => setConfirming(false)}>
                  {t.t('settings.cancel')}
                </button>
                <button type="button" class="btn danger" disabled={busy} onClick={forgetWifi}>
                  {t.t('settings.forgetWifi')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** "Synced via NTP (server) · 2 min ago", "From browser" or "Unknown". */
function timeText(t: Translator, poll: PollResult, ntp: DeviceInfo['ntp']): string {
  const source = poll.kind === 'ok' ? poll.status.timeSource : 'none';
  if (source === 'ntp') {
    const server = ntp.inUse ?? ntp.configured;
    if (ntp.lastSyncAgoS === null) {
      return t.t('settings.timeNtpPending', { server });
    }
    return t.t('settings.timeNtp', { server, ago: agoText(ntp.lastSyncAgoS, t.language) });
  }
  return t.t(source === 'browser' ? 'settings.timeBrowser' : 'settings.timeUnknown');
}

function SignalStrength({ rssi }: { rssi: number | null }) {
  const t = useI18n();
  if (rssi === null) {
    return null;
  }
  const bars = signalBars(rssi);
  return (
    <span class="signal">
      <span class="bars" role="img" aria-label={t.t('settings.signal', { bars })}>
        {BAR_GLYPHS.map((glyph, index) => (
          <span key={glyph} class={index < bars ? undefined : 'off'}>
            {glyph}
          </span>
        ))}
      </span>{' '}
      <span class="caption">{`${rssi < 0 ? '−' : ''}${Math.abs(rssi)} dBm`}</span>
    </span>
  );
}
