import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ReadoutProps {
  state: WorkbenchState;
}

/** The corner readout: label size in mm, the font size (and the fitted size) and the fit warnings. */
export function Readout({ state }: ReadoutProps) {
  const t = useI18n();
  const media = state.media.value;
  const design = state.design.value;
  const layout = state.layout.value;
  const size =
    media.kind === 'tape'
      ? t.t('canvas.size', { across: media.widthMm, along: t.number(layout.length, 1) })
      : t.t('canvas.size', { across: media.sizeMm[0], along: media.sizeMm[1] });
  const fontSize =
    design.fit === 'none'
      ? t.t('canvas.fontSize', { size: design.sizePt })
      : t.t('canvas.fittedSize', { size: design.sizePt, fitted: layout.drawnSizePt });
  return (
    <div class="readout">
      <span>{size}</span>
      <span>{fontSize}</span>
      {layout.warnings.map((warning) => (
        <span key={warning} class="readout-warning">
          {t.t(`warning.${warning}`)}
        </span>
      ))}
    </div>
  );
}
