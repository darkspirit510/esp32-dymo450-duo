import { useEffect, useState } from 'preact/hooks';
import { ApiError } from '../api/ApiError.ts';
import type { CalibrationOffset } from '../api/CalibrationOffset.ts';
import type { DeviceApi } from '../api/DeviceApi.ts';
import { corrected, formatMm, MAX_OFFSET_MM, OFFSET_STEP_MM, offsetMm } from '../calibration/offsets.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import type { MessageKey } from '../i18n/Messages.ts';
import { en } from '../i18n/en.ts';
import { MEDIA } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import { mediaTitle } from '../workbench/mediaText.ts';

interface CalibrationSectionProps {
  api: DeviceApi;
  /** A job is waiting or running: the whole section is locked. */
  busy: boolean;
  /** Sends the Media's Test pattern as an ordinary Print job; resolves to why it was refused, or `null`. */
  onPrintTestPattern: (media: Media) => Promise<string | null>;
}

type Load = { readonly kind: 'loading' } | { readonly kind: 'failed' } | { readonly kind: 'ok'; readonly offsets: Readonly<Record<string, CalibrationOffset>> };

const ZERO: CalibrationOffset = { across: 0, along: 0 };

/** An API code (or a printer blocker key) as its message key, or the generic one for a code the UI doesn't know. */
function messageKey(code: string): MessageKey {
  return code in en ? (code as MessageKey) : 'unknown-error';
}

/**
 * Settings → Printer calibration: every Media with its Calibration offset in mm. Selecting one offers Print test
 * pattern, the correction field(s) with Apply (added to the stored offset) and Reset to 0. Locked while busy.
 */
export function CalibrationSection({ api, busy, onPrintTestPattern }: CalibrationSectionProps) {
  const t = useI18n();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [selected, setSelected] = useState<Media | null>(null);
  const [across, setAcross] = useState('');
  const [along, setAlong] = useState('');
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);

  useEffect(() => {
    let current = true;
    api.calibration().then(
      (offsets) => current && setLoad({ kind: 'ok', offsets }),
      () => current && setLoad({ kind: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [api]);

  const offsets = load.kind === 'ok' ? load.offsets : {};
  const locked = busy || working;

  const select = (media: Media) => {
    setSelected(media.id === selected?.id ? null : media);
    setAcross('');
    setAlong('');
    setNotice(null);
    setError(null);
  };

  /** Runs one action on the selected Media, showing its outcome. */
  const run = async (action: () => Promise<MessageKey>) => {
    setWorking(true);
    setNotice(null);
    setError(null);
    try {
      setNotice(await action());
    } catch (failure) {
      setError(messageKey(failure instanceof ApiError ? failure.code : 'unknown-error'));
    } finally {
      setWorking(false);
    }
  };

  const store = async (media: Media, offset: CalibrationOffset): Promise<MessageKey> => {
    await api.setCalibration(media.id, offset);
    const next = { ...offsets };
    if (offset.across === 0 && offset.along === 0) {
      delete next[media.id];
    } else {
      next[media.id] = offset;
    }
    setLoad({ kind: 'ok', offsets: next });
    setAcross('');
    setAlong('');
    return 'settings.calibrationSaved';
  };

  const apply = (media: Media) => (event: Event) => {
    event.preventDefault();
    const correction = { across: Number(across || '0'), along: Number(along || '0') };
    void run(() => store(media, corrected(offsets[media.id] ?? ZERO, correction, media)));
  };

  const printTestPattern = (media: Media) =>
    run(async () => {
      const refusal = await onPrintTestPattern(media);
      if (refusal !== null) {
        throw new ApiError(refusal);
      }
      return 'settings.testPatternSent';
    });

  return (
    <section class="settings-section" aria-labelledby="settings-calibration">
      <h3 id="settings-calibration">{t.t('settings.calibration')}</h3>
      {load.kind === 'loading' && <p class="caption">{t.t('settings.deviceLoading')}</p>}
      {load.kind === 'failed' && <p class="caption">{t.t('settings.deviceOffline')}</p>}
      {load.kind === 'ok' && (
        <>
          <p class="caption">{t.t('settings.calibrationHint')}</p>
          {busy && <p class="caption">{t.t('settings.busyLocked')}</p>}
          <ul class="calibration-list">
            {MEDIA.map((media) => {
              const mm = offsetMm(offsets[media.id] ?? ZERO, media);
              const open = media.id === selected?.id;
              return (
                <li key={media.id}>
                  <button type="button" class="btn calibration-media" aria-pressed={open} disabled={locked} onClick={() => select(media)}>
                    <span>{mediaTitle(media, t)}</span>{' '}
                    <span class="calibration-offsets caption">
                      <span>{t.t('settings.calibrationAcross', { mm: formatMm(mm.across, t.language) })}</span>{' '}
                      {media.kind === 'paper' && <span>{t.t('settings.calibrationAlong', { mm: formatMm(mm.along, t.language) })}</span>}
                    </span>
                  </button>
                  {open && (
                    <form class="calibration-detail" onSubmit={apply(media)}>
                      <button type="button" class="btn" disabled={locked} onClick={() => void printTestPattern(media)}>
                        {t.t('settings.printTestPattern')}
                      </button>
                      <CorrectionField id="calibration-across" label={t.t('settings.correctionAcross')} value={across} disabled={locked} onInput={setAcross} />
                      {media.kind === 'paper' && (
                        <CorrectionField id="calibration-along" label={t.t('settings.correctionAlong')} value={along} disabled={locked} onInput={setAlong} />
                      )}
                      <div class="calibration-actions">
                        <button type="submit" class="btn" disabled={locked}>
                          {t.t('settings.calibrationApply')}
                        </button>
                        <button type="button" class="btn" disabled={locked} onClick={() => void run(() => store(media, ZERO))}>
                          {t.t('settings.calibrationReset')}
                        </button>
                      </div>
                      {notice !== null && <p role="status">{t.t(notice)}</p>}
                      {error !== null && (
                        <p class="settings-error" role="alert">
                          {t.t(error)}
                        </p>
                      )}
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function CorrectionField(props: { id: string; label: string; value: string; disabled: boolean; onInput: (value: string) => void }) {
  return (
    <label for={props.id}>
      {props.label}
      <input
        id={props.id}
        type="number"
        class="mono"
        step={OFFSET_STEP_MM}
        min={-MAX_OFFSET_MM}
        max={MAX_OFFSET_MM}
        placeholder="0.0"
        value={props.value}
        disabled={props.disabled}
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
    </label>
  );
}
