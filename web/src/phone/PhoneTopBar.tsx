import { useI18n } from '../i18n/I18nContext.ts';
import { GearButton } from '../workbench/GearButton.tsx';
import { MediaThumb } from '../workbench/MediaThumb.tsx';
import { mediaTitle } from '../workbench/mediaText.ts';
import type { WorkbenchState } from '../workbench/WorkbenchState.ts';
import type { PhoneUi, SheetKind } from './PhoneUi.ts';

/** The top bar's thumbnail is smaller than the picker's, at its own single scale. */
const TOP_BAR_PX_PER_MM = 0.22;

interface PhoneTopBarProps {
  state: WorkbenchState;
  ui: PhoneUi;
  shown: SheetKind | null;
  onOpenSettings: () => void;
}

/** The media button (thumbnail and Media name) on the left; the gear on the right, or Done while typing. */
export function PhoneTopBar({ state, ui, shown, onOpenSettings }: PhoneTopBarProps) {
  const t = useI18n();
  const media = state.media.value;
  const title = mediaTitle(media, t);
  return (
    <header class="top-bar phone-top-bar">
      <button
        type="button"
        class="media-button"
        aria-label={t.t('phone.media', { media: title })}
        aria-pressed={shown === 'media'}
        onClick={() => ui.toggle('media')}
      >
        <MediaThumb media={media} tapeType={state.tapeType.value} pxPerMm={TOP_BAR_PX_PER_MM} />
        <strong class="media-button-name">{title}</strong>
      </button>
      {ui.typing.value ? (
        <button
          type="button"
          class="btn done"
          // Keeps the label focused until the click, so the tap lands on Done and not on the gear.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
            ui.endTyping();
          }}
        >
          {t.t('phone.done')}
        </button>
      ) : (
        <GearButton state={state} onOpenSettings={onOpenSettings} />
      )}
    </header>
  );
}
