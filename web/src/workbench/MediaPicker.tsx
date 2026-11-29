import { useI18n } from '../i18n/I18nContext.ts';
import { MEDIA } from '../media/catalogue.ts';
import { MediaThumb } from './MediaThumb.tsx';
import { mediaSize, mediaTitle, localName } from './mediaText.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface MediaPickerProps {
  state: WorkbenchState;
  /** After a Media was chosen; the phone's Media sheet closes then. */
  onPicked?: () => void;
}

/**
 * The media picker: Tape and Paper groups in catalogue order, each entry a to-scale drawing with
 * name and size. One tap selects the Media and, with it, the printer. A sidebar in landscape,
 * a strip under the top bar in portrait and narrow windows, a grid in the phone's Media sheet (CSS).
 */
export function MediaPicker({ state, onPicked }: MediaPickerProps) {
  const t = useI18n();
  const selected = state.media.value;
  const group = (kind: 'tape' | 'paper', heading: string) => (
    <section class="media-group" aria-label={heading}>
      <h2 class="caption">{heading}</h2>
      <div class="media-list">
        {MEDIA.filter((media) => media.kind === kind).map((media) => (
          <button
            key={media.id}
            type="button"
            class="media-entry"
            aria-pressed={media.id === selected.id}
            aria-label={mediaTitle(media, t)}
            onClick={() => {
              state.selectMedia(media);
              onPicked?.();
            }}
          >
            <span class="media-thumb-box">
              <MediaThumb media={media} tapeType={state.tapeType.value} />
            </span>
            <span class="media-meta">
              <span class="media-name">{localName(media.name, t)}</span>
              <span class="media-size">{mediaSize(media, t)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
  return (
    <aside class="media-picker" aria-label={t.t('media.picker')}>
      {group('tape', t.t('media.tape'))}
      {group('paper', t.t('media.paper'))}
    </aside>
  );
}
