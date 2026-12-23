import { useMemo } from 'preact/hooks';
import { codeDots } from '../barcode/codeDots.ts';
import type { BarcodeElement } from '../design/BarcodeElement.ts';
import type { BarcodeLayout } from '../design/BarcodeLayout.ts';
import { fieldWords } from './fieldWords.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { DotsCanvas } from './DotsCanvas.tsx';
import { Icon } from './Icon.tsx';
import { pxRect } from './pxRect.ts';

interface BarcodeShapeProps {
  code: BarcodeElement;
  laidOut: BarcodeLayout;
  /** CSS px per mm. */
  s: number;
  colours: { readonly tape: string; readonly ink: string };
  /** The faded copy outside the Printable area. */
  ghost?: boolean;
}

/**
 * A QR code on the canvas: the dots it prints over its whole square, in the ink on the tape colour, so its quiet
 * zone knocks out what lies below as in the print; without a code, a dashed square with a faint QR glyph and, for a
 * Field, its Hint, which are never printed.
 */
export function BarcodeShape({ code: element, laidOut, s, colours, ghost = false }: BarcodeShapeProps) {
  const t = useI18n();
  const code = laidOut.code;
  const mask = useMemo(() => (code === null ? null : codeDots(code)), [code]);
  if (mask === null) {
    const { hint } = fieldWords(element.field, t);
    return (
      <div class="element qr-placeholder" data-element={laidOut.id} style={{ ...pxRect(laidOut, s), color: colours.ink }}>
        <Icon name="qr" />
        {!ghost && hint !== null && <span class="qr-hint">{hint}</span>}
      </div>
    );
  }
  return (
    <span class="element label-image" data-element={laidOut.id} style={pxRect(laidOut, s)}>
      <DotsCanvas mask={mask} colour={colours.ink} class="label-image-dots" {...(ghost ? {} : { label: t.t('qr.label') })} style={{ background: colours.tape }} />
    </span>
  );
}
