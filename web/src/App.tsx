import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { DeviceApi } from './api/DeviceApi.ts';
import type { FirmwareUploader } from './api/FirmwareUploader.ts';
import { xhrUpload } from './api/xhrUpload.ts';
import './app.css';
import { I18nContext } from './i18n/I18nContext.ts';
import { messagesOf, pickLanguage, type LanguageCode } from './i18n/languages.ts';
import { Translator } from './i18n/Translator.ts';
import type { BrowserSettings } from './persistence/BrowserSettings.ts';
import { Phone } from './phone/Phone.tsx';
import { useScreenLayout } from './phone/useScreenLayout.ts';
import { CanvasTextMeasure } from './render/CanvasTextMeasure.ts';
import { SettingsPanel } from './settings/SettingsPanel.tsx';
import { UpdateNotice } from './updates/UpdateNotice.tsx';
import { UpdateOverlay } from './updates/UpdateOverlay.tsx';
import { RESTART_WAIT_MS, UpdateState } from './updates/UpdateState.ts';
import { Workbench } from './workbench/Workbench.tsx';
import { WorkbenchState } from './workbench/WorkbenchState.ts';

function reloadPage(): void {
  window.location.reload();
}

/** About every 1 s, as the API expects. */
const POLL_MS = 1000;
/** ✓ Printed shows for about 1.5 s. */
const PRINTED_MS = 1500;

interface AppProps {
  version: string;
  /** Answers `/api/*` and the licence files; the component tests route it to the fake ESP32. */
  fetch: typeof globalThis.fetch;
  settings: BrowserSettings;
  /** `navigator.languages`, used until a language is picked by hand. */
  languages: readonly string[];
  pollMs?: number;
  /** How long ✓ Printed shows before copies reset to 1. */
  printedMs?: number;
  /** Sends a firmware file; XMLHttpRequest for its upload progress, the fake ESP32 in component tests. */
  uploadFirmware?: FirmwareUploader;
  /** How long "Restarting…" shows while the device is gone after an update. */
  restartWaitMs?: number | undefined;
  /** The device restarted into another Version: reloads the page, which came with the old firmware. */
  onNewFirmware?: () => void;
}

/** The designer: the Workbench, or the phone layout on small screens. The bundled fonts must be loaded before it renders, so text is measured in them. */
export function App({
  version,
  fetch,
  settings,
  languages,
  pollMs = POLL_MS,
  printedMs = PRINTED_MS,
  uploadFirmware = xhrUpload,
  restartWaitMs = RESTART_WAIT_MS,
  onNewFirmware = reloadPage,
}: AppProps) {
  const [language, setLanguage] = useState<LanguageCode>(() => settings.language() ?? pickLanguage(languages));
  const [showRulers, setShowRulers] = useState(() => settings.showRulers());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const api = useMemo(() => new DeviceApi(fetch, undefined, uploadFirmware), [fetch, uploadFirmware]);
  const state = useMemo(
    () => new WorkbenchState(api, settings, new CanvasTextMeasure(), printedMs),
    [api, settings, printedMs],
  );
  // Untouched prefills are drawn and printed in the UI language; set before the label is first painted.
  useLayoutEffect(() => state.setLanguage(language), [state, language]);
  const translator = useMemo(() => new Translator(language, messagesOf(language)), [language]);

  const updates = useMemo(() => new UpdateState(api, state.poll, restartWaitMs, onNewFirmware), [api, state, restartWaitMs, onNewFirmware]);
  useEffect(() => state.startPolling(pollMs), [state, pollMs]);
  useEffect(() => updates.start(), [updates]);
  useEffect(() => () => state.dispose(), [state]);
  useEffect(() => {
    void state.openOnLastPrintedMedia();
  }, [state]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  // Phones get the Canvas + sheets layout; both layouts share one WorkbenchState, so turning keeps everything.
  const layout = useScreenLayout();
  const phase = updates.phase.value;
  const outcome = updates.outcome.value;
  const poll = state.poll.value;
  const running = poll.kind === 'ok' ? poll.status.version : version;

  return (
    <I18nContext.Provider value={translator}>
      {layout === 'workbench' ? (
        <Workbench state={state} showRulers={showRulers} onOpenSettings={openSettings} />
      ) : (
        <Phone state={state} showRulers={showRulers} landscape={layout === 'phone-landscape'} onOpenSettings={openSettings} />
      )}
      {settingsOpen && (
        <SettingsPanel
          version={version}
          language={language}
          onLanguage={(chosen) => {
            setLanguage(chosen);
            settings.setLanguage(chosen);
          }}
          showRulers={showRulers}
          onShowRulers={(show) => {
            setShowRulers(show);
            settings.setShowRulers(show);
          }}
          onClose={closeSettings}
          fetch={fetch}
          api={api}
          busy={state.connection.value === 'printer.busy'}
          poll={state.poll}
          pollMs={pollMs}
          onPrintTestPattern={(media) => state.printTestPattern(media)}
          updates={updates}
        />
      )}
      {phase !== null && <UpdateOverlay phase={phase} />}
      {outcome !== null && <UpdateNotice outcome={outcome} running={running} onAcknowledge={() => void updates.acknowledge()} />}
    </I18nContext.Provider>
  );
}
