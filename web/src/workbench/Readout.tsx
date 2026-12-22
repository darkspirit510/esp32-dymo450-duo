import { useI18n } from '../i18n/I18nContext.ts';
import { chipText, FitChips } from './FitChips.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ReadoutProps {
  state: WorkbenchState;
  /** The phone shows the fit warnings as the amber chips here, since it has no footer for them. */
  chips?: boolean;
}

/** The corner readout: label size in mm, the font size (and the fitted size) and the fit warnings. */
export function Readout({ state, chips = false }: ReadoutProps) {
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
      {chips ? (
        <FitChips warnings={layout.warnings} onSelect={(warning) => state.selectWarning(warning)} />
      ) : (
        layout.warnings.map((warning) => (
          <span key={warning.kind} class="readout-warning">
            {chipText(t, warning)}
          </span>
        ))
      )}
    </div>
  );
}
