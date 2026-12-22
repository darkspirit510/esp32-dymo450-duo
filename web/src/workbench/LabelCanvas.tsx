import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { HorizontalAlign } from '../design/Design.ts';
import { LINE_BOX_EM } from '../design/FitModel.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { canvasScale, PHONE_CANVAS, WORKBENCH_CANVAS } from './canvasGeometry.ts';
import { DotsCanvas } from './DotsCanvas.tsx';
import { Ruler, RULER_PX } from './Ruler.tsx';
import { Readout } from './Readout.tsx';
import { labelColours } from './tapeColours.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

const MM_PER_PT = 25.4 / 72;
/** Room for the caret at the ends of a line, in CSS px. */
const CARET_PX = 2;
/** Content reaching less than this past the frame isn't shown as overflow, in mm. */
const OVERFLOW_TOLERANCE_MM = 0.05;

interface LabelCanvasProps {
  state: WorkbenchState;
  showRulers: boolean;
  /** The phone layout: fit chips in the readout, and typing reported as it starts and ends. */
  phone?: {
    onTypingStart: () => void;
    onTypingEnd: () => void;
  };
}

/**
 * The label in landscape at true proportions, centred in a dotted work area, with cm rulers along the
 * top and left edges. You type directly on the label: a textarea sits over the text frame in the
 * FitModel's size, line box and position, clipped at the frame like the print. The Image shows as the
 * dots it prints, in the ink colour. Whatever runs past the frame shows faded, and a dashed line marks
 * each end of the label it runs past; neither is printed. Long tape scrolls sideways.
 */
export function LabelCanvas({ state, showRulers, phone }: LabelCanvasProps) {
  const t = useI18n();
  const work = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = work.current;
    if (element === null) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        setArea({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const media = state.media.value;
  const edited = state.text.value;
  const layout = state.layout.value;
  const textLayout = state.textLayout.value;
  const colours = labelColours(media.kind, state.tapeType.value);
  const acrossMm = media.ppd.pageSize[0] * MM_PER_PT;
  const alongMm = layout.length;
  const rulerRoom = showRulers ? RULER_PX : 0;
  const room = phone === undefined ? WORKBENCH_CANVAS : PHONE_CANVAS;
  const s = canvasScale(alongMm, acrossMm, area.width - rulerRoom, area.height - rulerRoom, room);

  const frameWidth = (textLayout.frame[1] - textLayout.frame[0]) * s;
  const blockWidth = textLayout.blockWidth * s;
  const widest = Math.max(frameWidth, blockWidth);
  const boxes: Record<HorizontalAlign, readonly [left: number, width: number]> = {
    'left': [0, widest],
    'right': [frameWidth - widest, widest],
    'center': [(frameWidth - widest) / 2, widest],
    'center-block': [(frameWidth - blockWidth) / 2, blockWidth],
  };
  const [left, width] = boxes[edited.horizontalAlign];
  const lineHeight = textLayout.lineHeight * s;
  const textStyle = {
    width: `${width + 2 * CARET_PX}px`,
    top: `${(textLayout.blockTop - textLayout.band[0]) * s}px`,
    height: `${Math.max(textLayout.blockHeight * s, lineHeight)}px`,
    paddingInline: `${CARET_PX}px`,
    fontFamily: `"${edited.font}"`,
    fontWeight: edited.bold ? 700 : 400,
    fontStyle: edited.italic ? 'italic' : 'normal',
    textDecoration: edited.underline ? 'underline' : 'none',
    fontSize: `${textLayout.sizeMm * s}px`,
    lineHeight: String(LINE_BOX_EM),
    textAlign: edited.horizontalAlign === 'center-block' ? 'left' : edited.horizontalAlign,
    color: colours.ink,
  } as const;

  const dots = state.imageDots();
  const placed = layout.image;
  const [contentStart, contentEnd] = layout.contentFrame;
  const [extentStart, extentEnd] = layout.extent;
  const pastStart = Math.max(0, -extentStart);
  const pastEnd = Math.max(0, extentEnd - alongMm);
  // A faded copy spans the label and whatever runs past it, shown only outside the frame it is clipped at.
  const ghostStart = -pastStart;
  const faded = (clippedAt: readonly [number, number], content: JSX.Element) => {
    const from = (clippedAt[0] - ghostStart) * s;
    const to = (clippedAt[1] - ghostStart) * s;
    return (
      <div
        class="overflow"
        aria-hidden="true"
        style={{
          left: `${ghostStart * s}px`,
          width: `${(alongMm + pastStart + pastEnd) * s}px`,
          height: `${acrossMm * s}px`,
          maskImage: `linear-gradient(to right, #000 ${from}px, transparent ${from}px, transparent ${to}px, #000 ${to}px)`,
        }}
      >
        {content}
      </div>
    );
  };
  const textOverflow =
    textLayout.clipped.horizontal &&
    faded(
      textLayout.frame,
      <div
        class="overflow-text"
        style={{ ...textStyle, left: `${(textLayout.frame[0] - ghostStart) * s + left - CARET_PX}px`, marginTop: `${textLayout.band[0] * s}px` }}
      >
        {edited.text}
      </div>,
    );
  const imageOverflow =
    dots !== null &&
    placed?.clipped === true &&
    faded(
      layout.contentFrame,
      <DotsCanvas
        mask={dots}
        colour={colours.ink}
        class="label-image"
        style={{ left: `${(placed.x - ghostStart) * s}px`, top: `${placed.y * s}px`, width: `${placed.width * s}px`, height: `${placed.height * s}px` }}
      />,
    );

  const label = (
    <div class="label-wrap" style={{ width: `${alongMm * s}px`, height: `${acrossMm * s}px` }}>
      <div class={`label ${media.kind}`} style={{ width: `${alongMm * s}px`, height: `${acrossMm * s}px`, background: colours.tape }}>
        {dots !== null && placed !== null && (
          <div class="image-frame" style={{ left: `${contentStart * s}px`, width: `${(contentEnd - contentStart) * s}px` }}>
            <DotsCanvas
              mask={dots}
              colour={colours.ink}
              class="label-image"
              label={t.t('image.label')}
              style={{
                left: `${(placed.x - contentStart) * s}px`,
                top: `${placed.y * s}px`,
                width: `${placed.width * s}px`,
                height: `${placed.height * s}px`,
              }}
            />
          </div>
        )}
        <div
          class="text-frame"
          style={{
            left: `${textLayout.frame[0] * s}px`,
            top: `${textLayout.band[0] * s}px`,
            width: `${frameWidth}px`,
            height: `${(textLayout.band[1] - textLayout.band[0]) * s}px`,
          }}
        >
          <textarea
            ref={text}
            class="label-text"
            aria-label={t.t('canvas.text')}
            placeholder={t.t('canvas.placeholder')}
            spellcheck={false}
            wrap="off"
            value={edited.text}
            onInput={(event) => state.editText({ text: event.currentTarget.value })}
            onFocus={phone?.onTypingStart}
            onBlur={phone?.onTypingEnd}
            style={{ ...textStyle, left: `${left - CARET_PX}px` }}
          />
        </div>
      </div>
      {textOverflow}
      {imageOverflow}
      {pastStart > OVERFLOW_TOLERANCE_MM && <span class="label-end" style={{ left: '0px' }} />}
      {pastEnd > OVERFLOW_TOLERANCE_MM && <span class="label-end" style={{ left: `${alongMm * s}px` }} />}
    </div>
  );
  // Room beside the label for what runs past it, so it can be scrolled to.
  const overflowRoom = { marginLeft: `${pastStart * s}px`, marginRight: `${pastEnd * s}px` };

  return (
    <div
      class="work"
      ref={work}
      onPointerDown={(event) => {
        // A tap beside the label ends typing; touch browsers keep the keyboard up otherwise.
        if (phone !== undefined && event.target instanceof Element && event.target.closest('.label') === null) {
          text.current?.blur();
        }
      }}
    >
      <div class="stage">
        {showRulers ? (
          <div class="ruled" style={overflowRoom}>
            <span class="ruler-corner" />
            <Ruler orientation="along" lengthMm={alongMm} pxPerMm={s} />
            <Ruler orientation="across" lengthMm={acrossMm} pxPerMm={s} />
            {label}
          </div>
        ) : (
          <div style={overflowRoom}>{label}</div>
        )}
      </div>
      <Readout state={state} chips={phone !== undefined} />
    </div>
  );
}
