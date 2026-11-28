import { TAPE_MAX_MM, TAPE_MIN_MM } from '../design/FitModel.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { TAPE_TYPES } from '../media/catalogue.ts';
import { CommitField } from './CommitField.tsx';
import { localName, mediaTitle } from './mediaText.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface StatusBarProps {
  state: WorkbenchState;
}

/**
 * Below the canvas: the selected Media; for tape also the Tape type picker and Length Auto/Fixed with
 * the cm value, read-only when Auto. A Fixed length is clamped like Auto (typing 2 gives 4.00).
 */
export function StatusBar({ state }: StatusBarProps) {
  const t = useI18n();
  const media = state.media.value;
  const design = state.design.value;
  const lengthCm = state.layout.value.length / 10;
  const shownLength = t.number(lengthCm, 2);

  const setFixedLength = (text: string) => {
    const typed = Number(text.trim().replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(typed)) {
      return;
    }
    const fixedCm = Math.round(Math.min(TAPE_MAX_MM / 10, Math.max(TAPE_MIN_MM / 10, typed)) * 100) / 100;
    state.edit({ tapeLength: { mode: 'fixed', fixedCm } });
  };

  return (
    <div class="status-bar">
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
          <span class="group">
            <span class="caption">{t.t('statusbar.length')}</span>
            <span class="segmented">
              <button
                type="button"
                class="btn"
                aria-pressed={design.tapeLength.mode === 'auto'}
                onClick={() => state.edit({ tapeLength: { ...design.tapeLength, mode: 'auto' } })}
              >
                {t.t('statusbar.lengthAuto')}
              </button>
              <button
                type="button"
                class="btn"
                aria-pressed={design.tapeLength.mode === 'fixed'}
                // A Fixed length starts from the length shown, so switching changes nothing on the label.
                onClick={() => state.edit({ tapeLength: { mode: 'fixed', fixedCm: Math.round(lengthCm * 100) / 100 } })}
              >
                {t.t('statusbar.lengthFixed')}
              </button>
            </span>
            <CommitField
              type="text"
              inputMode="decimal"
              class="length"
              label={t.t('statusbar.lengthCm')}
              readOnly={design.tapeLength.mode === 'auto'}
              value={shownLength}
              onCommit={setFixedLength}
            />
            <span class="hint">cm</span>
          </span>
        </>
      )}
    </div>
  );
}
