import { Fragment, type JSX } from 'preact';
import type { FitMode, HorizontalAlign, VerticalAlign } from '../design/Design.ts';
import { FONT_FAMILIES, type FontFamily } from '../design/FontFamily.ts';
import { FONT_SIZES_PT, stepFontSize } from '../design/fontSizes.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { Icon } from './Icon.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

const HORIZONTAL: readonly [HorizontalAlign, MessageKey, 'align-left' | 'align-center' | 'align-right' | 'align-center-block'][] = [
  ['left', 'toolbar.left', 'align-left'],
  ['center', 'toolbar.center', 'align-center'],
  ['right', 'toolbar.right', 'align-right'],
  ['center-block', 'toolbar.centerBlock', 'align-center-block'],
];
const VERTICAL: readonly [VerticalAlign, MessageKey, 'align-top' | 'align-middle' | 'align-bottom'][] = [
  ['top', 'toolbar.top', 'align-top'],
  ['middle', 'toolbar.middle', 'align-middle'],
  ['bottom', 'toolbar.bottom', 'align-bottom'],
];
const FIT: readonly [FitMode, MessageKey][] = [
  ['none', 'toolbar.fitNone'],
  ['fit', 'toolbar.fitFit'],
  ['shrink-to-fit', 'toolbar.fitShrink'],
];

interface TextControlsProps {
  state: WorkbenchState;
  /** The phone's Format sheet: each control on a row of its own under a caption, with 44 px targets (CSS). */
  labelled?: boolean;
}

/**
 * The Text's controls: font · size with A−/A+ · B/I/U · horizontal alignment · vertical alignment · text fit ·
 * Auto width (tape only).
 * Everything formats the whole text block of the edited Text. Inline in the toolbar row's context group, or
 * labelled rows in the phone's Format sheet.
 */
export function TextControls({ state, labelled = false }: TextControlsProps) {
  const t = useI18n();
  const edited = state.text.value;
  const layout = state.textLayout.value;
  // With Fit or Shrink to fit the size box shows the size actually drawn, e.g. 22.3.
  const shownSize = edited.fit === 'none' ? edited.sizePt : layout.drawnSizePt;
  const sizes: readonly number[] = (FONT_SIZES_PT as readonly number[]).includes(shownSize)
    ? FONT_SIZES_PT
    : [...FONT_SIZES_PT, shownSize].sort((a, b) => a - b);
  // A−/A+ step from the size drawn under Fit, but from the chosen size (the upper bound) under Shrink to fit.
  const stepFrom = edited.fit === 'shrink-to-fit' ? edited.sizePt : shownSize;
  // Under Fit a chosen size would have no effect, so choosing one turns fitting off.
  const chooseSize = (sizePt: number) => state.editText({ sizePt, ...(edited.fit === 'fit' ? { fit: 'none' as const } : {}) });

  const controls: readonly (readonly [MessageKey, JSX.Element])[] = [
    [
      'toolbar.font',
      <select aria-label={t.t('toolbar.font')} value={edited.font} onChange={(event) => state.editText({ font: event.currentTarget.value as FontFamily })}>
        {FONT_FAMILIES.map((family) => (
          <option key={family} value={family}>
            {family}
          </option>
        ))}
      </select>,
    ],
    [
      'toolbar.size',
      <span class="group">
        <button type="button" class="btn" aria-label={t.t('toolbar.smaller')} onClick={() => chooseSize(stepFontSize(stepFrom, -1))}>
          A−
        </button>
        <select aria-label={t.t('toolbar.size')} value={String(shownSize)} onChange={(event) => chooseSize(Number(event.currentTarget.value))}>
          {sizes.map((size) => (
            <option key={size} value={String(size)} disabled={!(FONT_SIZES_PT as readonly number[]).includes(size)}>
              {t.number(size, Number.isInteger(size) ? 0 : 1)}
            </option>
          ))}
        </select>
        <button type="button" class="btn" aria-label={t.t('toolbar.larger')} onClick={() => chooseSize(stepFontSize(stepFrom, 1))}>
          A+
        </button>
      </span>,
    ],
    [
      'toolbar.style',
      <span class="segmented">
        <button type="button" class="btn bold" aria-label={t.t('toolbar.bold')} aria-pressed={edited.bold} onClick={() => state.editText({ bold: !edited.bold })}>
          {t.t('toolbar.boldShort')}
        </button>
        <button type="button" class="btn italic" aria-label={t.t('toolbar.italic')} aria-pressed={edited.italic} onClick={() => state.editText({ italic: !edited.italic })}>
          {t.t('toolbar.italicShort')}
        </button>
        <button
          type="button"
          class="btn underline"
          aria-label={t.t('toolbar.underline')}
          aria-pressed={edited.underline}
          onClick={() => state.editText({ underline: !edited.underline })}
        >
          {t.t('toolbar.underlineShort')}
        </button>
      </span>,
    ],
    [
      'toolbar.horizontalAlign',
      <span class="segmented" role="group" aria-label={t.t('toolbar.horizontalAlign')}>
        {HORIZONTAL.map(([align, key, icon]) => (
          <button
            key={align}
            type="button"
            class="btn"
            aria-label={t.t(key)}
            title={t.t(key)}
            aria-pressed={edited.horizontalAlign === align}
            onClick={() => state.editText({ horizontalAlign: align })}
          >
            <Icon name={icon} />
          </button>
        ))}
      </span>,
    ],
    [
      'toolbar.verticalAlign',
      <span class="segmented" role="group" aria-label={t.t('toolbar.verticalAlign')}>
        {VERTICAL.map(([align, key, icon]) => (
          <button
            key={align}
            type="button"
            class="btn"
            aria-label={t.t(key)}
            title={t.t(key)}
            aria-pressed={edited.verticalAlign === align}
            onClick={() => state.editText({ verticalAlign: align })}
          >
            <Icon name={icon} />
          </button>
        ))}
      </span>,
    ],
    [
      'toolbar.fit',
      <span class="segmented" role="group" aria-label={t.t('toolbar.fit')}>
        {FIT.map(([fit, key]) => (
          <button key={fit} type="button" class="btn" aria-pressed={edited.fit === fit} onClick={() => state.editText({ fit })}>
            {t.t(key)}
          </button>
        ))}
      </span>,
    ],
    ...(state.media.value.kind === 'tape'
      ? [
          [
            'toolbar.autoWidth',
            <button
              type="button"
              class="btn"
              title={t.t('toolbar.autoWidthHint')}
              aria-pressed={edited.autoWidth}
              onClick={() => state.setAutoWidth(!edited.autoWidth)}
            >
              {t.t('toolbar.autoWidth')}
            </button>,
          ] as const,
        ]
      : []),
  ];

  if (labelled) {
    return (
      <div class="format-rows">
        {controls.map(([caption, control]) => (
          <div key={caption} class="format-row">
            <span class="caption">{t.t(caption)}</span>
            {control}
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      {controls.map(([caption, control]) => (
        <Fragment key={caption}>{control}</Fragment>
      ))}
    </>
  );
}
