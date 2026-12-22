import { useState } from 'preact/hooks';
import type { LayoutWarning, WarningKind } from '../design/LayoutWarning.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { Translator } from '../i18n/Translator.ts';

interface FitChipsProps {
  warnings: readonly LayoutWarning[];
  /** A chip was clicked: select the first Element it names. */
  onSelect: (warning: LayoutWarning) => void;
}

/** A warning's chip text: "{chip} ({count})" when it names several Elements. */
export function chipText(t: Translator, warning: LayoutWarning): string {
  const chip = t.t(`warning.${warning.kind}`);
  return warning.elements.length > 1 ? t.t('warning.count', { chip, count: warning.elements.length }) : chip;
}

/**
 * Amber chips beside the summary line, one per warning. Clicking one selects the first Element it names and
 * shows its detail, which also shows on hover. Never blocking.
 */
export function FitChips({ warnings, onSelect }: FitChipsProps) {
  const t = useI18n();
  const [open, setOpen] = useState<WarningKind | null>(null);
  if (warnings.length === 0) {
    return null;
  }
  return (
    <span class="fit-chips">
      {warnings.map((warning) => (
        <span key={warning.kind} class="chip-wrap">
          <button
            type="button"
            class="chip"
            title={t.t(`warning.${warning.kind}.detail`)}
            aria-expanded={open === warning.kind}
            onClick={() => {
              onSelect(warning);
              setOpen(open === warning.kind ? null : warning.kind);
            }}
          >
            {chipText(t, warning)}
          </button>
          {open === warning.kind && (
            <span class="chip-detail" role="note">
              {t.t(`warning.${warning.kind}.detail`)}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
