import { useI18n } from '../i18n/I18nContext.ts';
import { TAPE_TYPES } from '../media/catalogue.ts';
import { BoxReadout } from './BoxReadout.tsx';
import { localName, mediaTitle } from './mediaText.ts';
import { TapeLength } from './TapeLength.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface StatusBarProps {
  state: WorkbenchState;
}

/** Below the canvas: the readout on the left, then the selected Media; for tape also the Tape type picker and Length Auto/Fixed with the cm value. */
export function StatusBar({ state }: StatusBarProps) {
  const t = useI18n();
  const media = state.media.value;

  return (
    <div class="status-bar">
      <BoxReadout state={state} />
      <span class="group">
        <span class="caption">{t.t('statusbar.media')}</span>
        <strong>{mediaTitle(media, t)}</strong>
      </span>
      {media.kind === 'tape' && (
        <>
          <span class="group">
            <span class="caption">{t.t('statusbar.tapeType')}</span>
            <select
              aria-label={t.t('statusbar.tapeType')}
              value={String(state.tapeType.value.escC)}
              onChange={(event) => {
                const chosen = TAPE_TYPES.find((tapeType) => String(tapeType.escC) === event.currentTarget.value);
                if (chosen !== undefined) {
                  state.selectTapeType(chosen);
                }
              }}
            >
              {TAPE_TYPES.map((tapeType) => (
                <option key={tapeType.id} value={String(tapeType.escC)}>
                  {localName(tapeType.name, t)}
                </option>
              ))}
            </select>
          </span>
          <TapeLength state={state} />
        </>
      )}
    </div>
  );
}
