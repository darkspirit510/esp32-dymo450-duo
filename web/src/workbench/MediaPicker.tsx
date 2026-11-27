import { useI18n } from '../i18n/I18nContext.ts';
import { MEDIA } from '../media/catalogue.ts';
import { mediaSize, mediaTitle, localName } from './mediaText.ts';
import { labelColours } from './tapeColours.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

/** One scale for every thumbnail, so their sizes compare. */
const THUMB_PX_PER_MM = 0.45;
/** Tape is continuous; its thumbnail shows a fixed stretch of it. */
const TAPE_THUMB_LENGTH_MM = 160;

interface MediaPickerProps {
  state: WorkbenchState;
}

/**
 * The media picker: Tape and Paper groups in catalogue order, each entry a to-scale drawing with
 * name and size. One tap selects the Media and, with it, the printer. A sidebar in landscape,
 * a strip under the top bar in portrait and narrow windows (CSS).
 */
export function MediaPicker({ state }: MediaPickerProps) {
  const t = useI18n();
  const selected = state.media.value;
  const colours = labelColours('tape', state.tapeType.value);
  const group = (kind: 'tape' | 'paper', heading: string) => (
    <section class="media-group" aria-label={heading}>
      <h2 class="caption">{heading}</h2>
      <div class="media-list">
        {MEDIA.filter((media) => media.kind === kind).map((media) => {
          const [along, across] = media.kind === 'tape' ? [TAPE_THUMB_LENGTH_MM, media.widthMm] : [media.sizeMm[1], media.sizeMm[0]];
          return (
            <button
              key={media.id}
              type="button"
              class="media-entry"
              aria-pressed={media.id === selected.id}
              aria-label={mediaTitle(media, t)}
              onClick={() => state.selectMedia(media)}
            >
              <span class="media-thumb-box">
                <span
                  class={`media-thumb ${media.kind}`}
                  style={{
                    width: `${along * THUMB_PX_PER_MM}px`,
                    height: `${Math.max(3, across * THUMB_PX_PER_MM)}px`,
                    background: media.kind === 'tape' ? colours.tape : '#ffffff',
                  }}
                />
              </span>
              <span class="media-meta">
                <span class="media-name">{localName(media.name, t)}</span>
                <span class="media-size">{mediaSize(media, t)}</span>
              </span>
            </button>
          );
        })}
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
