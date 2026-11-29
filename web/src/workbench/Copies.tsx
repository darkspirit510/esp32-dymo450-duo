import { useI18n } from '../i18n/I18nContext.ts';
import { CommitField } from './CommitField.tsx';
import { MAX_COPIES, MIN_COPIES, type WorkbenchState } from './WorkbenchState.ts';

interface CopiesProps {
  state: WorkbenchState;
}

/** Copies −/+ (1–99) with the typed value between them. */
export function Copies({ state }: CopiesProps) {
  const t = useI18n();
  const copies = state.copies.value;
  const locked = state.locked.value;
  return (
    <span class="group copies-group">
      <span class="caption">{t.t('footer.copies')}</span>
      <button
        type="button"
        class="btn"
        aria-label={t.t('footer.fewer')}
        disabled={locked || copies <= MIN_COPIES}
        onClick={() => state.setCopies(copies - 1)}
      >
        −
      </button>
      <CommitField
        type="number"
        class="copies"
        label={t.t('footer.copies')}
        min={MIN_COPIES}
        max={MAX_COPIES}
        value={String(copies)}
        disabled={locked}
        onCommit={(text) => state.setCopies(Number(text))}
      />
      <button
        type="button"
        class="btn"
        aria-label={t.t('footer.more')}
        disabled={locked || copies >= MAX_COPIES}
        onClick={() => state.setCopies(copies + 1)}
      >
        +
      </button>
    </span>
  );
}
