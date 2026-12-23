import { useI18n } from '../i18n/I18nContext.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface BoxReadoutProps {
  state: WorkbenchState;
}

/**
 * The readout at the left of the status bar: the selected Element's position and size in mm, plus the size in
 * pt (and the drawn size) for a Text, the dots per module for a QR code or the thickness for a Line; with nothing selected, the label's size.
 */
export function BoxReadout({ state }: BoxReadoutProps) {
  const t = useI18n();
  const media = state.media.value;
  const selected = state.selectedElement.value;
  const mm = (value: number) => t.number(value, 1);
  if (selected === null) {
    const size =
      media.kind === 'tape'
        ? t.t('canvas.size', { across: media.widthMm, along: mm(state.layout.value.length) })
        : t.t('canvas.size', { across: media.sizeMm[0], along: media.sizeMm[1] });
    return (
      <span class="box-readout">
        <span>{size}</span>
      </span>
    );
  }
  const box = state.boxOf(selected);
  let detail = null;
  if (selected.kind === 'text') {
    detail =
      selected.fit === 'none'
        ? t.t('canvas.fontSize', { size: selected.sizePt })
        : t.t('canvas.fittedSize', { size: selected.sizePt, fitted: state.textLayout.value.drawnSizePt });
  } else if (selected.kind === 'barcode') {
    const code = state.layout.value.barcodes.find((laidOut) => laidOut.id === selected.id)?.code;
    detail = code === null || code === undefined ? null : t.t('qr.dotsPerModule', { d: code.dotsPerModule });
  } else if (selected.kind === 'line') {
    detail = t.t('line.thickness', { mm: mm(selected.orientation === 'horizontal' ? box.h : box.w) });
  }
  return (
    <span class="box-readout">
      <span>{t.t('readout.box', { x: mm(box.x), y: mm(box.y), w: mm(box.w), h: mm(box.h) })}</span>
      {detail !== null && <span>{detail}</span>}
    </span>
  );
}
