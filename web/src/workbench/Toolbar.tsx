import { useI18n } from '../i18n/I18nContext.ts';
import { ArrangeControls } from './ArrangeControls.tsx';
import { Icon } from './Icon.tsx';
import { ImageControls } from './ImageControls.tsx';
import { LineControls } from './LineControls.tsx';
import { TextControls } from './TextControls.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ToolbarProps {
  state: WorkbenchState;
}

/**
 * The toolbar row above the canvas, wrapping when narrow: Add (Text, Line, and the docked Image until Images
 * become Elements) · the context group for the selected Element · the arrange group, right-aligned. With
 * nothing selected the context group says how to select something.
 */
export function Toolbar({ state }: ToolbarProps) {
  const t = useI18n();
  const selected = state.selectedElement.value;
  let context;
  if (selected?.kind === 'text') {
    context = <TextControls state={state} />;
  } else if (selected?.kind === 'line') {
    context = <LineControls state={state} line={selected} />;
  } else {
    context = <span class="nothing-selected">{t.t('toolbar.nothingSelected')}</span>;
  }
  return (
    <div class="toolbar" role="toolbar" aria-label={t.t('toolbar.label')}>
      <span class="add segmented" role="group" aria-label={t.t('add.label')}>
        <button type="button" class="btn" title={t.t('add.textHint')} aria-label={t.t('add.textHint')} onClick={() => state.addText()}>
          <Icon name="text" />
          {t.t('add.text')}
        </button>
        <button type="button" class="btn" title={t.t('add.lineHint')} aria-label={t.t('add.lineHint')} onClick={() => state.addLine()}>
          <Icon name="line" />
          {t.t('add.line')}
        </button>
      </span>
      <ImageControls state={state} />
      <span class="context">{context}</span>
      <ArrangeControls state={state} />
    </div>
  );
}
