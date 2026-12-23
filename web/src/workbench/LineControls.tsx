import type { LineElement } from '../design/LineElement.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

const ORIENTATIONS: readonly [LineElement['orientation'], MessageKey][] = [
  ['horizontal', 'line.horizontal'],
  ['vertical', 'line.vertical'],
];
const STYLES: readonly [LineElement['style'], MessageKey][] = [
  ['solid', 'line.solid'],
  ['dashed', 'line.dashed'],
  ['dotted', 'line.dotted'],
];

interface LineControlsProps {
  state: WorkbenchState;
  line: LineElement;
}

/** The selected Line's controls: Horizontal / Vertical · Solid / Dashed / Dotted · Thinner / Thicker with the value in mm. */
export function LineControls({ state, line }: LineControlsProps) {
  const t = useI18n();
  const thickness = line.orientation === 'horizontal' ? line.box.h : line.box.w;
  return (
    <>
      <span class="segmented">
        {ORIENTATIONS.map(([orientation, key]) => (
          <button
            key={orientation}
            type="button"
            class="btn"
            aria-pressed={line.orientation === orientation}
            disabled={line.locked && line.orientation !== orientation}
            onClick={() => state.setLineOrientation(orientation)}
          >
            {t.t(key)}
          </button>
        ))}
      </span>
      <span class="segmented">
        {STYLES.map(([style, key]) => (
          <button key={style} type="button" class="btn" aria-pressed={line.style === style} onClick={() => state.setLineStyle(style)}>
            {t.t(key)}
          </button>
        ))}
      </span>
      <span class="group">
        <button type="button" class="btn" disabled={line.locked} onClick={() => state.stepLineThickness(-1)}>
          {t.t('line.thinner')}
        </button>
        <span class="value">{t.t('line.thickness', { mm: t.number(thickness, 1) })}</span>
        <button type="button" class="btn" disabled={line.locked} onClick={() => state.stepLineThickness(1)}>
          {t.t('line.thicker')}
        </button>
      </span>
    </>
  );
}
