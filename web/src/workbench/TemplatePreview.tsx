import { TEXT_FRAME_INSET_MM } from '../design/FitModel.ts';
import { alongImageablePoints } from '../media/dots.ts';
import type { Media } from '../media/Media.ts';
import type { Template } from '../templates/Template.ts';

const MM_PER_PT = 25.4 / 72;
/** One scale for every preview, so their sizes compare. */
const PREVIEW_PX_PER_MM = 1.2;

interface TemplatePreviewProps {
  template: Template;
  media: Media;
}

/**
 * A to-scale drawing of a Template on its Media: each Field's box as an outline, Lines as drawn. A frame-following
 * Text shows as the printable band inset along the Media, its text frame.
 */
export function TemplatePreview({ template, media }: TemplatePreviewProps) {
  const [across, along] = media.kind === 'paper' ? media.sizeMm : [media.widthMm, 40];
  const [x0, , x1] = media.ppd.imageableArea;
  const [alongStart, alongEnd] = alongImageablePoints(media);
  const frame = {
    x: alongStart * MM_PER_PT + TEXT_FRAME_INSET_MM,
    y: x0 * MM_PER_PT,
    w: (alongEnd - alongStart) * MM_PER_PT - 2 * TEXT_FRAME_INSET_MM,
    h: (x1 - x0) * MM_PER_PT,
  };
  return (
    <svg
      class="template-preview"
      aria-hidden="true"
      viewBox={`0 0 ${along} ${across}`}
      width={along * PREVIEW_PX_PER_MM}
      height={across * PREVIEW_PX_PER_MM}
    >
      <rect class="template-preview-label" x="0" y="0" width={along} height={across} rx="1.5" />
      {template.fields.map(({ key, seed }) => {
        const box = seed.box ?? frame;
        return <rect key={key} class={seed.kind === 'line' ? 'template-preview-line' : 'template-preview-box'} x={box.x} y={box.y} width={box.w} height={box.h} />;
      })}
    </svg>
  );
}
