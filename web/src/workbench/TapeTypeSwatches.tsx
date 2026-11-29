import { useI18n } from '../i18n/I18nContext.ts';
import { TAPE_TYPES } from '../media/catalogue.ts';
import { localName } from './mediaText.ts';
import { labelColours } from './tapeColours.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TapeTypeSwatchesProps {
  state: WorkbenchState;
}

/** The 13 Tape types as swatches in their screen colours, each with its name. */
export function TapeTypeSwatches({ state }: TapeTypeSwatchesProps) {
  const t = useI18n();
  const selected = state.tapeType.value;
  return (
    <div class="swatches" role="group" aria-label={t.t('statusbar.tapeType')}>
      {TAPE_TYPES.map((tapeType) => {
        const colours = labelColours('tape', tapeType);
        return (
          <button
            key={tapeType.id}
            type="button"
            class="swatch"
            aria-pressed={tapeType.id === selected.id}
            onClick={() => state.selectTapeType(tapeType)}
          >
            <span class="swatch-colour" aria-hidden="true" style={{ background: colours.tape, color: colours.ink }}>
              Aa
            </span>
            <span>{localName(tapeType.name, t)}</span>
          </button>
        );
      })}
    </div>
  );
}
