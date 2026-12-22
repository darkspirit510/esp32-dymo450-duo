import type { WorkbenchState } from './WorkbenchState.ts';

const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const;

/**
 * The Workbench's keys: ⌘Z / ⇧⌘Z (Ctrl on other systems) undo and redo, also while typing on the label; ⌘D
 * duplicates; the arrows nudge (Shift for 5 mm); Delete or Backspace deletes; Enter starts typing in the selected
 * Text; Escape selects nothing. Outside ⌘Z, keys typed into a field or the label, or inside a dialog, are left
 * alone, and Enter still presses a focused button.
 */
export function handleWorkbenchKey(state: WorkbenchState, event: KeyboardEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('[role="dialog"]') != null) {
    return;
  }
  const onLabel = target?.classList.contains('label-text') === true;
  const inField = target?.closest('input, textarea, select, [contenteditable="true"]') != null;
  const command = event.metaKey || event.ctrlKey;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

  if (command && !event.altKey && key === 'z') {
    if (inField && !onLabel) {
      return;
    }
    event.preventDefault();
    if (event.shiftKey) {
      state.redo();
    } else {
      state.undo();
    }
    return;
  }
  if (inField) {
    return;
  }
  if (command) {
    if (key === 'd' && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      state.duplicate();
    }
    return;
  }
  const selected = state.selected.value;
  if (key in ARROWS) {
    if (selected !== null) {
      event.preventDefault();
      state.nudge(ARROWS[key as keyof typeof ARROWS], event.shiftKey);
    }
  } else if (key === 'Delete' || key === 'Backspace') {
    if (selected !== null) {
      event.preventDefault();
      state.deleteSelected();
    }
  } else if (key === 'Enter') {
    if (selected !== null && target?.closest('button, a, summary') == null) {
      event.preventDefault();
      state.startTyping();
    }
  } else if (key === 'Escape' && selected !== null) {
    state.select(null);
  }
}
