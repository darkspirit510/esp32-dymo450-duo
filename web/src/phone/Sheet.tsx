import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { Icon } from '../workbench/Icon.tsx';
import { ImageControls } from '../workbench/ImageControls.tsx';
import { MediaPicker } from '../workbench/MediaPicker.tsx';
import { TapeLength } from '../workbench/TapeLength.tsx';
import { TapeTypeSwatches } from '../workbench/TapeTypeSwatches.tsx';
import { TextControls } from '../workbench/TextControls.tsx';
import type { WorkbenchState } from '../workbench/WorkbenchState.ts';
import type { PhoneUi, SheetKind } from './PhoneUi.ts';

const TITLES: Readonly<Record<SheetKind, MessageKey>> = {
  media: 'media.picker',
  format: 'toolbar.label',
  image: 'image.label',
  tape: 'media.tape',
};

interface SheetProps {
  state: WorkbenchState;
  ui: PhoneUi;
  kind: SheetKind;
  /** In landscape the sheet is the fixed side panel: no grab handle, no close button. */
  landscape: boolean;
}

/**
 * A bottom sheet above the bottom bar, keeping the label visible: Media (a grid of thumbnails),
 * Format (labelled rows), Image (labelled rows) or Tape (length and Tape type swatches). The Workbench's own controls fill it.
 */
export function Sheet({ state, ui, kind, landscape }: SheetProps) {
  const t = useI18n();
  const title = t.t(TITLES[kind]);
  return (
    <section class={`sheet sheet-${kind}`} aria-label={title}>
      {!landscape && <div class="sheet-grab" aria-hidden="true" />}
      <div class="sheet-head">
        <h2>{title}</h2>
        {!landscape && (
          <button type="button" class="btn sheet-close" aria-label={t.t('phone.closeSheet')} onClick={() => ui.close()}>
            <Icon name="close" />
          </button>
        )}
      </div>
      <div class="sheet-body">
        {kind === 'media' && <MediaPicker state={state} onPicked={() => ui.close()} />}
        {kind === 'format' && <TextControls state={state} labelled />}
        {kind === 'image' && <ImageControls state={state} image={state.sheetImage.value} labelled />}
        {kind === 'tape' && (
          <>
            <TapeLength state={state} />
            <span class="caption">{t.t('statusbar.tapeType')}</span>
            <TapeTypeSwatches state={state} />
          </>
        )}
      </div>
    </section>
  );
}
