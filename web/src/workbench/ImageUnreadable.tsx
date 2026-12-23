import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface ImageUnreadableProps {
  state: WorkbenchState;
}

/** "Can't read this image" while the last picture picked or dropped couldn't be read. */
export function ImageUnreadable({ state }: ImageUnreadableProps) {
  const t = useI18n();
  return state.imageUnreadable.value ? (
    <span class="image-error" role="alert">
      {t.t('image.unreadable')}
    </span>
  ) : null;
}
