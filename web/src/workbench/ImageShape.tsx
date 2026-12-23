import type { ImageElement } from '../design/ImageElement.ts';
import type { ImageLayout } from '../design/ImageLayout.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { DotsCanvas } from './DotsCanvas.tsx';
import { fieldWords } from './fieldWords.ts';
import { Icon } from './Icon.tsx';
import { pxRect } from './pxRect.ts';

interface ImageShapeProps {
  image: ImageElement;
  laidOut: ImageLayout;
  /** CSS px per mm. */
  s: number;
  colours: { readonly tape: string; readonly ink: string };
  /** The faded copy outside the Printable area: an empty slot shows without its words there. */
  ghost?: boolean;
}

/**
 * An Image on the canvas: its picture as the dots it prints, in the ink on the tape colour, so its white knocks
 * out what lies below as in the print; or, as an empty slot, a dashed box with a picture icon and "Click or drop a
 * picture", which is never printed.
 */
export function ImageShape({ image, laidOut, s, colours, ghost = false }: ImageShapeProps) {
  const t = useI18n();
  const placed = laidOut.picture;
  if (image.picture === undefined || placed === null) {
    const { hint } = fieldWords(image.field, t);
    return (
      <div class="element image-slot" data-element={image.id} style={{ ...pxRect(laidOut, s), color: colours.ink }}>
        <Icon name="image" />
        {!ghost && <span>{hint === null ? t.t('image.emptySlot') : t.t('image.emptySlotHint', { hint })}</span>}
      </div>
    );
  }
  const mask = image.picture.dots({ width: placed.widthDots, height: placed.heightDots }, image.photo);
  return (
    <span class="element label-image" data-element={image.id} style={pxRect({ x: placed.x, y: placed.y, w: placed.width, h: placed.height }, s)}>
      <DotsCanvas mask={mask} colour={colours.ink} class="label-image-dots" {...(ghost ? {} : { label: t.t('image.label') })} style={{ background: colours.tape }} />
    </span>
  );
}
