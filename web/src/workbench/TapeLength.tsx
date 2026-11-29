import { TAPE_MAX_MM, TAPE_MIN_MM } from '../design/FitModel.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { CommitField } from './CommitField.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TapeLengthProps {
  state: WorkbenchState;
}

/**
 * Length Auto/Fixed with the cm value, read-only when Auto. A Fixed length is clamped like Auto
 * (typing 2 gives 4.00).
 */
export function TapeLength({ state }: TapeLengthProps) {
  const t = useI18n();
  const design = state.design.value;
  const lengthCm = state.layout.value.length / 10;

  const setFixedLength = (text: string) => {
    const typed = Number(text.trim().replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(typed)) {
      return;
    }
    const fixedCm = Math.round(Math.min(TAPE_MAX_MM / 10, Math.max(TAPE_MIN_MM / 10, typed)) * 100) / 100;
    state.edit({ tapeLength: { mode: 'fixed', fixedCm } });
  };

  return (
    <span class="group tape-length">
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
        value={t.number(lengthCm, 2)}
        onCommit={setFixedLength}
      />
      <span class="hint">cm</span>
    </span>
  );
}
