import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DeviceApi } from '../api/DeviceApi.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { LANGUAGES, type LanguageCode } from '../i18n/languages.ts';
import { Icon } from '../workbench/Icon.tsx';
import type { PollResult } from '../workbench/PollResult.ts';
import type { Media } from '../media/Media.ts';
import { CalibrationSection } from './CalibrationSection.tsx';
import { DeviceSection } from './DeviceSection.tsx';
import { DiagnosticsView } from './DiagnosticsView.tsx';
import { FontLicence } from './FontLicence.tsx';
import { REPOSITORY_URL } from './repository.ts';
import { UpdatesSection } from './UpdatesSection.tsx';
import type { UpdateState } from '../updates/UpdateState.ts';

interface SettingsPanelProps {
  version: string;
  language: LanguageCode;
  onLanguage: (language: LanguageCode) => void;
  showRulers: boolean;
  onShowRulers: (show: boolean) => void;
  onClose: () => void;
  fetch: typeof globalThis.fetch;
  api: DeviceApi;
  /** A job is waiting or running, from the latest status poll. */
  busy: boolean;
  /** The latest status poll: the device clock for Time and the Diagnostics times. */
  poll: ReadonlySignal<PollResult>;
  /** The status poll interval; the Diagnostics view reads the device half as often. */
  pollMs: number;
  /** Sends a Media's Test pattern as a Print job; resolves to why it was refused, or `null`. */
  onPrintTestPattern: (media: Media) => Promise<string | null>;
  updates: UpdateState;
}

/**
 * Slides in from the right over the Design and closes with ✕, Escape or a tap outside.
 * Sections: Language, Editor, Device, Printer calibration, Updates, Diagnostics (a sub-view) and About.
 */
export function SettingsPanel({
  version,
  language,
  onLanguage,
  showRulers,
  onShowRulers,
  onClose,
  fetch,
  api,
  busy,
  poll,
  pollMs,
  onPrintTestPattern,
  updates,
}: SettingsPanelProps) {
  const t = useI18n();
  const close = useRef<HTMLButtonElement>(null);
  const [diagnostics, setDiagnostics] = useState(false);
  useEffect(() => {
    // Focus goes back to what opened the panel (the gear) when it closes.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [onClose]);

  return (
    <div class="settings-layer">
      <div class="settings-backdrop" data-testid="settings-backdrop" onClick={onClose} />
      <div class="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header class="settings-head">
          <h2 id="settings-title">{t.t('settings.title')}</h2>
          <button type="button" class="btn" ref={close} aria-label={t.t('settings.close')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>

        {diagnostics ? (
          <DiagnosticsView api={api} busy={busy} poll={poll} pollMs={2 * pollMs} onBack={() => setDiagnostics(false)} />
        ) : (
          <>
          <section class="settings-section">
            <h3>{t.t('settings.language')}</h3>
            {LANGUAGES.map((option) => (
              <label key={option.code} class="choice" lang={option.code}>
                <input
                  type="radio"
                  name="language"
                  value={option.code}
                  checked={option.code === language}
                  onChange={() => onLanguage(option.code)}
                />
                {option.name}
              </label>
            ))}
          </section>

          <section class="settings-section">
            <h3>{t.t('settings.editor')}</h3>
            <label class="choice">
              <input type="checkbox" checked={showRulers} onChange={(event) => onShowRulers(event.currentTarget.checked)} />
              {t.t('settings.showRulers')}
            </label>
          </section>

          <DeviceSection api={api} busy={busy} poll={poll} />

          <CalibrationSection api={api} busy={busy} onPrintTestPattern={onPrintTestPattern} />

          <UpdatesSection updates={updates} busy={busy} poll={poll} version={version} />

          <section class="settings-section">
            <h3>{t.t('settings.diagnostics')}</h3>
            <button type="button" class="btn" onClick={() => setDiagnostics(true)}>
              {t.t('settings.openDiagnostics')}
            </button>
          </section>

          <section class="settings-section">
            <h3>{t.t('settings.about')}</h3>
            <dl class="facts">
              <dt>{t.t('settings.version')}</dt>
              <dd class="mono">{version}</dd>
            </dl>
            <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
              {t.t('settings.repository')}
            </a>
            <h4 class="caption">{t.t('settings.licences')}</h4>
            <FontLicence family="Arimo" slug="arimo" fetch={fetch} />
            <FontLicence family="Archivo Narrow" slug="archivo-narrow" fetch={fetch} />
          </section>
          </>
        )}
      </div>
    </div>
  );
}
