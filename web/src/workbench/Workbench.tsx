import { useEffect } from 'preact/hooks';
import { Footer } from './Footer.tsx';
import { LabelCanvas } from './LabelCanvas.tsx';
import { MediaPicker } from './MediaPicker.tsx';
import { MediaSwitchDialog } from './MediaSwitchDialog.tsx';
import { ReloadDialog } from './ReloadDialog.tsx';
import { StatusBar } from './StatusBar.tsx';
import { TemplateApplyDialog } from './TemplateApplyDialog.tsx';
import { Toolbar } from './Toolbar.tsx';
import { TopBar } from './TopBar.tsx';
import { WaitingDialog } from './WaitingDialog.tsx';
import { handleWorkbenchKey } from './workbenchKeys.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface WorkbenchProps {
  state: WorkbenchState;
  showRulers: boolean;
  onOpenSettings: () => void;
}

/**
 * The Workbench on iPad and laptop: top bar, media sidebar, toolbar, canvas and status bar, footer, and the
 * keys for Undo/Redo, nudging, Duplicate and Delete.
 * In portrait and narrow windows the sidebar becomes a strip under the top bar (CSS).
 */
export function Workbench({ state, showRulers, onOpenSettings }: WorkbenchProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => handleWorkbenchKey(state, event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state]);

  return (
    <div class="workbench">
      <TopBar state={state} onOpenSettings={onOpenSettings} />
      <MediaPicker state={state} templates />
      <main class="main">
        <Toolbar state={state} />
        <LabelCanvas state={state} showRulers={showRulers} />
        <StatusBar state={state} />
      </main>
      <Footer state={state} />
      <MediaSwitchDialog state={state} />
      <TemplateApplyDialog state={state} />
      <ReloadDialog state={state} />
      {state.waitingForMedia.value && <WaitingDialog state={state} />}
    </div>
  );
}
