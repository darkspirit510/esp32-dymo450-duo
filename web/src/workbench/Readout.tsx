import { useI18n } from '../i18n/I18nContext.ts';
import { FitChips } from './FitChips.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ReadoutProps {
  state: WorkbenchState;
}

/**
 * The phone's corner readout: label size in mm, the font size (and the fitted size) and the warnings as amber
 * chips, since the phone has no footer for them. The Workbench reads out in its status bar instead.
 */
export function Readout({ state }: ReadoutProps) {
  const t = useI18n();
  const media = state.media.value;
  const edited = state.text.value;
  const layout = state.layout.value;
  const size =
    media.kind === 'tape'
      ? t.t('canvas.size', { across: media.widthMm, along: t.number(layout.length, 1) })
      : t.t('canvas.size', { across: media.sizeMm[0], along: media.sizeMm[1] });
  const fontSize =
    edited.fit === 'none'
      ? t.t('canvas.fontSize', { size: edited.sizePt })
      : t.t('canvas.fittedSize', { size: edited.sizePt, fitted: state.textLayout.value.drawnSizePt });
  return (
    <div class="readout">
      <span>{size}</span>
      <span>{fontSize}</span>
      <FitChips warnings={layout.warnings} onSelect={(warning) => state.selectWarning(warning)} />
    </div>
  );
}
