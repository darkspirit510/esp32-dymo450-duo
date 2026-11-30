import { useI18n } from '../i18n/I18nContext.ts';
import type { UpdatePhase } from './UpdatePhase.ts';

interface UpdateOverlayProps {
  phase: UpdatePhase;
}

/** Whole percent of `done` in `total`; 0 while the size is unknown. */
function percent(done: number, total: number): number {
  return total > 0 ? Math.min(100, Math.floor((100 * done) / total)) : 0;
}

/**
 * The modal "Updating, don't power off" over everything, from the upload or download through the restart. It has
 * no controls: an update can't be stopped once it runs.
 */
export function UpdateOverlay({ phase }: UpdateOverlayProps) {
  const t = useI18n();
  let text: string;
  if (phase.kind === 'restarting') {
    text = t.t('updates.restarting');
  } else if (phase.kind === 'verifying') {
    text = t.t('updates.verifying');
  } else {
    text = t.t(phase.kind === 'uploading' ? 'updates.uploading' : 'updates.downloading', { percent: percent(phase.done, phase.total) });
  }
  return (
    <div class="modal-layer update-layer">
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="update-title" aria-describedby="update-text">
        <h2 id="update-title">{t.t('updates.overlayTitle')}</h2>
        <p id="update-text" role="status">
          {text}
        </p>
        {phase.kind !== 'restarting' && <progress max={100} value={phase.kind === 'verifying' ? 100 : percent(phase.done, phase.total)} />}
      </div>
    </div>
  );
}
