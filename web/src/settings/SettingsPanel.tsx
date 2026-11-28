import { useEffect, useRef } from 'preact/hooks';
import type { DeviceApi } from '../api/DeviceApi.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { LANGUAGES, type LanguageCode } from '../i18n/languages.ts';
import { Icon } from '../workbench/Icon.tsx';
import { DeviceSection } from './DeviceSection.tsx';
import { FontLicence } from './FontLicence.tsx';
import { REPOSITORY_URL } from './repository.ts';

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
}

/**
 * Slides in from the right over the Design and closes with ✕, Escape or a tap outside.
 * This slice has Language, Editor, Device and About; Calibration, Updates and Diagnostics follow.
 */
export function SettingsPanel({ version, language, onLanguage, showRulers, onShowRulers, onClose, fetch, api, busy }: SettingsPanelProps) {
  const t = useI18n();
  const close = useRef<HTMLButtonElement>(null);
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

        <DeviceSection api={api} busy={busy} />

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
      </div>
    </div>
  );
}
