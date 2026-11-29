import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';
import { labelColours } from './tapeColours.ts';

/** One scale for every thumbnail in the picker, so their sizes compare. */
export const THUMB_PX_PER_MM = 0.45;
/** Tape is continuous; its thumbnail shows a fixed stretch of it. */
const TAPE_THUMB_LENGTH_MM = 160;

interface MediaThumbProps {
  media: Media;
  tapeType: TapeType;
  pxPerMm?: number;
}

/** A to-scale drawing of a Media in landscape; tape takes the Tape type's colour. */
export function MediaThumb({ media, tapeType, pxPerMm = THUMB_PX_PER_MM }: MediaThumbProps) {
  const [along, across] = media.kind === 'tape' ? [TAPE_THUMB_LENGTH_MM, media.widthMm] : [media.sizeMm[1], media.sizeMm[0]];
  return (
    <span
      class={`media-thumb ${media.kind}`}
      aria-hidden="true"
      style={{
        width: `${along * pxPerMm}px`,
        height: `${Math.max(3, across * pxPerMm)}px`,
        background: labelColours(media.kind, tapeType).tape,
      }}
    />
  );
}
