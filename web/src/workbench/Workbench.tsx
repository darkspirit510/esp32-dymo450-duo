import { Footer } from './Footer.tsx';
import { LabelCanvas } from './LabelCanvas.tsx';
import { MediaPicker } from './MediaPicker.tsx';
import { StatusBar } from './StatusBar.tsx';
import { Toolbar } from './Toolbar.tsx';
import { TopBar } from './TopBar.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface WorkbenchProps {
  state: WorkbenchState;
  showRulers: boolean;
  onOpenSettings: () => void;
}

/**
 * The Workbench on iPad and laptop: top bar, media sidebar, toolbar, canvas and status bar, footer.
 * In portrait and narrow windows the sidebar becomes a strip under the top bar (CSS).
 */
export function Workbench({ state, showRulers, onOpenSettings }: WorkbenchProps) {
  const poll = state.poll.value;
  return (
    <div class="workbench">
      <TopBar updateAvailable={poll.kind === 'ok' && poll.status.update.available} onOpenSettings={onOpenSettings} />
      <MediaPicker state={state} />
      <main class="main">
        <Toolbar state={state} />
        <LabelCanvas state={state} showRulers={showRulers} />
        <StatusBar state={state} />
      </main>
      <Footer state={state} />
    </div>
  );
}
