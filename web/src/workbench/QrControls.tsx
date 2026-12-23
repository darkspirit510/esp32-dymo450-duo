import { useEffect, useRef, useState } from 'preact/hooks';
import { ERROR_CORRECTIONS, type BarcodeElement } from '../design/BarcodeElement.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { fieldWords } from './fieldWords.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface QrControlsProps {
  state: WorkbenchState;
  code: BarcodeElement;
}

/**
 * The selected QR code's controls: the inline Data field, which takes the caret on Enter or a click on the selected
 * code, and the QR settings ▾ pop-over with the error correction and, read-only, the resulting version, modules and
 * dots per module. A Locked QR code takes both, since they fill it in and format it.
 */
export function QrControls({ state, code }: QrControlsProps) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  const data = useRef<HTMLInputElement>(null);
  const request = state.qrDataRequest.value;
  const handled = useRef(request);
  useEffect(() => {
    if (request === handled.current) {
      return;
    }
    handled.current = request;
    data.current?.focus();
  }, [request]);
  const placed = state.layout.value.barcodes.find((laidOut) => laidOut.id === code.id)?.code ?? null;

  return (
    <>
      <input
        ref={data}
        type="text"
        class="qr-data"
        aria-label={t.t('qr.data')}
        placeholder={fieldWords(code.field, t).example ?? t.t('qr.dataPlaceholder')}
        spellcheck={false}
        autocomplete="off"
        value={code.data}
        onInput={(event) => state.setQrData(code.id, event.currentTarget.value)}
        onKeyDown={(event) => {
          if (code.field !== undefined && !event.isComposing && (event.key === 'Enter' || event.key === 'Tab')) {
            // A QR Field is single-line: Enter and Tab go on to the next Field, Shift+Tab back.
            event.preventDefault();
            state.nextField(event.key === 'Tab' && event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape' || event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
      />
      <span class="qr-settings-wrap">
        <button type="button" class="btn" aria-expanded={open} aria-label={t.t('qr.settings')} onClick={() => setOpen(!open)}>
          {t.t('qr.settings')}
          <span aria-hidden="true"> ▾</span>
        </button>
        {open && (
          <div
            class="qr-settings"
            role="dialog"
            aria-label={t.t('qr.settings')}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setOpen(false);
              }
            }}
          >
            <fieldset>
              <legend>{t.t('qr.errorCorrection')}</legend>
              {ERROR_CORRECTIONS.map((level) => (
                <label key={level}>
                  <input
                    type="radio"
                    name={`ecc-${code.id}`}
                    checked={code.options.errorCorrection === level}
                    onChange={() => state.setQrErrorCorrection(code.id, level)}
                  />
                  {t.t(`qr.ecc.${level}`)}
                </label>
              ))}
            </fieldset>
            {placed !== null && (
              <ul class="qr-facts">
                <li>{t.t('qr.version', { n: placed.version })}</li>
                <li>{t.t('qr.modules', { m: placed.size })}</li>
                <li>{t.t('qr.dotsPerModule', { d: placed.dotsPerModule })}</li>
              </ul>
            )}
          </div>
        )}
      </span>
    </>
  );
}
