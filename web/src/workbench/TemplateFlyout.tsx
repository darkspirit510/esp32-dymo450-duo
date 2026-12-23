import { useI18n } from '../i18n/I18nContext.ts';
import type { Media } from '../media/Media.ts';
import { localized } from '../media/localized.ts';
import { templatesFor } from '../templates/catalogue.ts';
import type { FlyoutPosition } from './FlyoutPosition.ts';
import { localName } from './mediaText.ts';
import { TemplatePreview } from './TemplatePreview.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

interface TemplateFlyoutProps {
  state: WorkbenchState;
  media: Media;
  /** Where it sits on screen, beside or under its entry. */
  position: FlyoutPosition;
  onPicked: () => void;
}

/**
 * "Templates for {media}": each Template of a paper Media with a to-scale preview, its name and its Fields, *Text*
 * first, the one in use marked. Picking one applies it on its Media, switching to it.
 */
export function TemplateFlyout({ state, media, position, onPicked }: TemplateFlyoutProps) {
  const t = useI18n();
  const inUse = state.media.value.id === media.id ? state.templateInUse.value : null;
  return (
    <div
      class="template-flyout"
      role="menu"
      aria-label={t.t('templates.heading', { media: localName(media.name, t) })}
      style={{ left: `${position.left}px`, top: `${position.top}px`, maxHeight: `${position.maxHeight}px` }}
    >
      <h3 class="caption">{t.t('templates.heading', { media: localName(media.name, t) })}</h3>
      {templatesFor(media).map((template) => {
        const name = localName(template.name, t);
        // Both halves of a Template share their Hints: each is named once.
        const fields = [...new Set(template.fields.flatMap((field) => (field.hint === undefined ? [] : [localized(field.hint, t.language)])))];
        return (
          <button
            key={template.id}
            type="button"
            role="menuitem"
            class="template-item"
            aria-label={name}
            onClick={() => {
              onPicked();
              state.applyTemplate(template, media);
            }}
          >
            <TemplatePreview template={template} media={media} />
            <span class="template-meta">
              <span class="template-name">{name}</span>
              <span class="template-fields">{fields.join(', ')}</span>
            </span>
            {inUse === template.id && <span class="template-in-use">{t.t('templates.inUse')}</span>}
          </button>
        );
      })}
    </div>
  );
}
