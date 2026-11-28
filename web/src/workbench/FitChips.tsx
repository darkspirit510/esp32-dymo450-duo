import { useState } from 'preact/hooks';
import type { FitWarning } from '../design/Layout.ts';
import { useI18n } from '../i18n/I18nContext.ts';

interface FitChipsProps {
  warnings: readonly FitWarning[];
}

/** Amber chips beside the summary line, one per fit warning; the detail shows on hover or tap. Never blocking. */
export function FitChips({ warnings }: FitChipsProps) {
  const t = useI18n();
  const [open, setOpen] = useState<FitWarning | null>(null);
  if (warnings.length === 0) {
    return null;
  }
  return (
    <span class="fit-chips">
      {warnings.map((warning) => (
        <span key={warning} class="chip-wrap">
          <button
            type="button"
            class="chip"
            title={t.t(`warning.${warning}.detail`)}
            aria-expanded={open === warning}
            onClick={() => setOpen(open === warning ? null : warning)}
          >
            {t.t(`warning.${warning}`)}
          </button>
          {open === warning && (
            <span class="chip-detail" role="note">
              {t.t(`warning.${warning}.detail`)}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
