import { useMemo } from 'preact/hooks';
import { LabelCanvas } from '../workbench/LabelCanvas.tsx';
import { MediaSwitchDialog } from '../workbench/MediaSwitchDialog.tsx';
import { ReloadDialog } from '../workbench/ReloadDialog.tsx';
import { WaitingDialog } from '../workbench/WaitingDialog.tsx';
import type { WorkbenchState } from '../workbench/WorkbenchState.ts';
import './phone.css';
import { PhoneFoot } from './PhoneFoot.tsx';
import { PhoneUi } from './PhoneUi.ts';
import { PhoneTopBar } from './PhoneTopBar.tsx';
import { Sheet } from './Sheet.tsx';

interface PhoneProps {
  state: WorkbenchState;
  showRulers: boolean;
  landscape: boolean;
  onOpenSettings: () => void;
}

/**
 * The phone layout, "Canvas + sheets": top bar, the label filling the screen, one bottom sheet at a
 * time, the status line and the bottom bar. In landscape the sheet and everything below it form a
 * fixed side panel on the right. While typing only the top bar and the label stay.
 */
export function Phone({ state, showRulers, landscape, onOpenSettings }: PhoneProps) {
  const ui = useMemo(() => new PhoneUi(), []);
  const typing = ui.typing.value;
  const shown = ui.shownSheet({ landscape, tape: state.media.value.kind === 'tape' });
  const sheet = shown !== null && <Sheet state={state} ui={ui} kind={shown} landscape={landscape} />;
  const foot = !typing && <PhoneFoot state={state} ui={ui} shown={shown} />;
  const typingEvents = useMemo(() => ({ onTypingStart: () => ui.startTyping(), onTypingEnd: () => ui.endTyping() }), [ui]);

  // The canvas keeps its place among the children, so turning the phone never remounts the label.
  return (
    <div class={`phone ${landscape ? 'landscape' : 'portrait'}${typing ? ' typing' : ''}`}>
      <PhoneTopBar state={state} ui={ui} shown={shown} onOpenSettings={onOpenSettings} />
      <LabelCanvas state={state} showRulers={showRulers} phone={typingEvents} />
      {landscape ? (
        !typing && (
          <div class="side-panel">
            {sheet}
            {foot}
          </div>
        )
      ) : (
        <>
          {sheet}
          {foot}
        </>
      )}
      <MediaSwitchDialog state={state} />
      <ReloadDialog state={state} />
      {state.waitingForMedia.value && <WaitingDialog state={state} />}
    </div>
  );
}
