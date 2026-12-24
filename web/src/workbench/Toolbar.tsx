import { useI18n } from '../i18n/I18nContext.ts';
import { ArrangeControls } from './ArrangeControls.tsx';
import { fieldWords } from './fieldWords.ts';
import { Icon } from './Icon.tsx';
import { ImageControls } from './ImageControls.tsx';
import { ImageUnreadable } from './ImageUnreadable.tsx';
import { LineControls } from './LineControls.tsx';
import { PictureButton } from './PictureButton.tsx';
import { QrControls } from './QrControls.tsx';
import { TextControls } from './TextControls.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ToolbarProps {
  state: WorkbenchState;
}

/**
 * The toolbar above the canvas: Add (Text, Image, Line, QR; QR on paper only) · the arrange group, right-aligned, and
 * below them the context group for the selected Element on a row of its own, so (de)selecting keeps the toolbar's
 * height. With nothing selected the context group says how to select something. Add Image opens the file picker first; only a picture it can read adds the Image.
 */
export function Toolbar({ state }: ToolbarProps) {
  const t = useI18n();
  const selected = state.selectedElement.value;
  let context;
  if (selected?.kind === 'text') {
    context = <TextControls state={state} />;
  } else if (selected?.kind === 'image') {
    context = <ImageControls state={state} image={selected} />;
  } else if (selected?.kind === 'line') {
    context = <LineControls state={state} line={selected} />;
  } else if (selected?.kind === 'barcode') {
    context = <QrControls state={state} code={selected} />;
  } else {
    context = <span class="nothing-selected">{t.t('toolbar.nothingSelected')}</span>;
  }
  // A Field starts the context group with its blue hint chip: "{hint} · e.g. {example}" while empty, "{hint}" once filled.
  const words = fieldWords(selected?.field, t);
  let chip = null;
  if (selected !== null && words.hint !== null) {
    const filled =
      (selected.kind === 'text' && state.shownText.value.trim() !== '') ||
      (selected.kind === 'image' && selected.picture !== undefined) ||
      (selected.kind === 'barcode' && selected.data !== '');
    chip = (
      <span class="hint-chip">{filled || words.example === null ? words.hint : t.t('field.hintEmpty', { hint: words.hint, example: words.example })}</span>
    );
  }
  return (
    <div class="toolbar" role="toolbar" aria-label={t.t('toolbar.label')}>
      <span class="add segmented" role="group" aria-label={t.t('add.label')}>
        <button type="button" class="btn" title={t.t('add.textHint')} aria-label={t.t('add.textHint')} onClick={() => state.addText()}>
          <Icon name="text" />
          {t.t('add.text')}
        </button>
        <PictureButton state={state} name={t.t('add.imageHint')} onPicture={(source) => state.addImage(source)}>
          <Icon name="image" />
          {t.t('add.image')}
        </PictureButton>
        <button type="button" class="btn" title={t.t('add.lineHint')} aria-label={t.t('add.lineHint')} onClick={() => state.addLine()}>
          <Icon name="line" />
          {t.t('add.line')}
        </button>
        <button
          type="button"
          class="btn"
          title={t.t(state.canAddQr.value ? 'add.qrHint' : 'add.qrTape')}
          aria-label={t.t('add.qrHint')}
          disabled={!state.canAddQr.value}
          onClick={() => state.addQr()}
        >
          <Icon name="qr" />
          {t.t('add.qr')}
        </button>
      </span>
      <ImageUnreadable state={state} />
      <span class="context">
        {chip}
        {context}
      </span>
      <ArrangeControls state={state} />
    </div>
  );
}
