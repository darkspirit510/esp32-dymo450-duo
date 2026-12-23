import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { dpiOf } from '../media/dots.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { BarcodeShape } from './BarcodeShape.tsx';
import { canvasScale, PHONE_CANVAS, WORKBENCH_CANVAS } from './canvasGeometry.ts';
import { fieldWords } from './fieldWords.ts';
import { singleLineText } from '../templates/singleLineText.ts';
import { ImageShape } from './ImageShape.tsx';
import { LineShape } from './LineShape.tsx';
import { pxRect } from './pxRect.ts';
import { PICTURE_TYPES, readPicture } from './readPicture.ts';
import { Ruler, RULER_PX } from './Ruler.tsx';
import { Readout } from './Readout.tsx';
import { SelectionLayer } from './SelectionLayer.tsx';
import { labelColours } from './tapeColours.ts';
import { textBlockStyle } from './textBlockStyle.ts';
import { TextShape } from './TextShape.tsx';
import type { WorkbenchState } from './WorkbenchState.ts';

const MM_PER_PT = 25.4 / 72;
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
 * top and left edges. The Elements are drawn in list order, last on top; you type directly on the edited Text:
 * a textarea sits over its box in the FitModel's size, line box and position, clipped at the box like the
 * print. Images show as the dots they print, in the ink colour, or as empty slots, which a click on the selected slot
 * fills from the file picker. A faint dashed guide marks the 2.6 mm inset.
 * Whatever lies outside the Printable area shows faded, and a dashed line marks each end of the label it runs
 * past; neither is printed. Elements with a warning get an amber outline. Long tape scrolls sideways.
 * Elements are selected, moved, resized and typed into on the label ([SelectionLayer]); a press beside them
 * selects nothing. The phone keeps the size readout in the canvas corner; the Workbench has it in the status bar.
 */
export function LabelCanvas({ state, showRulers, phone }: LabelCanvasProps) {
  const t = useI18n();
  const work = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [typing, setTyping] = useState(false);
  // Put the caret at the end of the edited Text when typing is asked for (tap on the selected Text, Enter).
  const typingRequest = state.typingRequest.value;
  const handledRequest = useRef(typingRequest);
  useEffect(() => {
    const textarea = text.current;
    if (typingRequest === handledRequest.current || textarea === null) {
      return;
    }
    handledRequest.current = typingRequest;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, [typingRequest]);
  // Open the file picker when a selected empty slot asks for a picture; what is picked goes into that slot.
  const picker = useRef<HTMLInputElement>(null);
  const pictureFor = useRef<string | null>(null);
  useEffect(() => {
    let current = state.pictureRequest.peek();
    // Subscribed rather than read in an effect, so the picker opens within the tap that asked for it (browsers
    // refuse a picker outside a user gesture), and a request from before this canvas was drawn is never replayed.
    return state.pictureRequest.subscribe((request) => {
      if (request !== null && request !== current) {
        pictureFor.current = request.id;
        picker.current?.click();
      }
      current = request;
    });
  }, [state]);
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
  const design = state.design.value;
  const edited = state.text.value;
  const shown = state.shownText.value;
  const layout = state.layout.value;
  const textLayout = state.textLayout.value;
  const colours = labelColours(media.kind, state.tapeType.value);
  const acrossMm = media.ppd.pageSize[0] * MM_PER_PT;
  const alongMm = layout.length;
  const rulerRoom = showRulers ? RULER_PX : 0;
  const room = phone === undefined ? WORKBENCH_CANVAS : PHONE_CANVAS;
  const s = canvasScale(alongMm, acrossMm, area.width - rulerRoom, area.height - rulerRoom, room);

  const editedInverted = edited.invert && !textLayout.empty;
  // Tape-coloured text only on its ink box: an empty inverted Text keeps an ink placeholder and caret.
  const editedBlock = textBlockStyle(edited, textLayout, s, editedInverted ? colours.tape : colours.ink);
  const frameWidth = (textLayout.frame[1] - textLayout.frame[0]) * s;

  const [extentStart, extentEnd] = layout.extent;
  const pastStart = Math.max(0, -extentStart);
  const pastEnd = Math.max(0, extentEnd - alongMm);
  // A faded copy spans the label and whatever runs past it, shown only outside the frame it is clipped at.
  const ghostStart = -pastStart;
  const ghostWidth = (alongMm + pastStart + pastEnd) * s;
  const faded = (clippedAt: readonly [number, number], content: JSX.Element) => {
    const from = (clippedAt[0] - ghostStart) * s;
    const to = (clippedAt[1] - ghostStart) * s;
    return (
      <div
        class="overflow"
        aria-hidden="true"
        style={{
          left: `${ghostStart * s}px`,
          width: `${ghostWidth}px`,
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
        // In ink even when inverted: past its box there is no black box for white text to show on.
        style={{
          ...editedBlock.style,
          color: colours.ink,
          left: `${(textLayout.frame[0] - ghostStart) * s + editedBlock.left}px`,
          marginTop: `${textLayout.band[0] * s}px`,
        }}
      >
        {shown}
      </div>,
    );
  const words = fieldWords(edited.field, t);
  // An empty Field: its Example as the placeholder, a dashed blue frame and its Hint on the top edge. Never printed.
  const emptyField = edited.field !== undefined && shown.trim() === '';
  const texts = new Map(layout.texts.map((laidOut) => [laidOut.id, laidOut]));
  const lines = new Map(layout.lines.map((laidOut) => [laidOut.id, laidOut]));
  const images = new Map(layout.images.map((laidOut) => [laidOut.id, laidOut]));
  const barcodes = new Map(layout.barcodes.map((laidOut) => [laidOut.id, laidOut]));
  // A Design without a Text still offers the *Text* Template's Text to type into, on top.
  const drawn = design.elements.some((element) => element.id === edited.id) ? design.elements : [...design.elements, edited];
  /** Every Element in list order, the edited Text as `editable` (the textarea) or as a static copy. */
  const elements = (editable: boolean) =>
    drawn.map((element) => {
      if (element.kind === 'line') {
        const line = lines.get(element.id);
        return line === undefined ? null : <LineShape key={element.id} line={line} s={s} ink={colours.ink} dotMm={25.4 / dpiOf(media)} />;
      }
      if (element.kind === 'image') {
        const image = images.get(element.id);
        return image === undefined ? null : <ImageShape key={element.id} image={element} laidOut={image} s={s} colours={colours} ghost={!editable} />;
      }
      if (element.kind === 'barcode') {
        const barcode = barcodes.get(element.id);
        return barcode === undefined ? null : <BarcodeShape key={element.id} code={element} laidOut={barcode} s={s} colours={colours} ghost={!editable} />;
      }
      if (editable && element.id === edited.id) {
        return (
          <div
            key={element.id}
            class={`element text-frame${emptyField ? ' field-empty' : ''}`}
            data-element={element.id}
            style={{
              left: `${textLayout.frame[0] * s}px`,
              top: `${textLayout.band[0] * s}px`,
              width: `${frameWidth}px`,
              height: `${(textLayout.band[1] - textLayout.band[0]) * s}px`,
              background: editedInverted ? colours.ink : 'transparent',
            }}
          >
            <textarea
              ref={text}
              class="label-text"
              aria-label={t.t('canvas.text')}
              placeholder={words.example ?? t.t('canvas.placeholder')}
              spellcheck={false}
              wrap="off"
              value={shown}
              onInput={(event) => {
                const textarea = event.currentTarget;
                state.editText({ text: textarea.value });
                // A single-line Field turned pasted line breaks into spaces: show what it keeps.
                if (textarea.value !== state.shownText.value) {
                  // After the paste, where it ended once its line breaks are spaces (`\r\n` becomes one).
                  const caret = singleLineText(textarea.value.slice(0, textarea.selectionStart)).length;
                  textarea.value = state.shownText.value;
                  textarea.setSelectionRange(caret, caret);
                }
              }}
              onFocus={() => {
                setTyping(true);
                state.select(edited.id);
                phone?.onTypingStart();
              }}
              onBlur={() => {
                setTyping(false);
                phone?.onTypingEnd();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.blur();
                } else if (state.singleLine.value && !event.isComposing && (event.key === 'Enter' || event.key === 'Tab')) {
                  // Single-line Fields: Enter and Tab go to the next Field, Shift+Tab to the previous one.
                  event.preventDefault();
                  state.nextField(event.key === 'Tab' && event.shiftKey ? -1 : 1);
                }
              }}
              style={{ ...editedBlock.style, left: `${editedBlock.left}px` }}
            />
            {emptyField && words.hint !== null && <span class="field-hint">{words.hint}</span>}
          </div>
        );
      }
      const laidOut = element.id === edited.id ? textLayout : texts.get(element.id);
      return laidOut === undefined ? null : <TextShape key={element.id} text={element} laidOut={laidOut} s={s} colours={colours} />;
    });

  const printable = layout.printableArea;
  // Outside the Printable area along or across: the faded copy shows there only.
  const outside = [
    `linear-gradient(to right, #000 ${(printable.x - ghostStart) * s}px, transparent ${(printable.x - ghostStart) * s}px, transparent ${(printable.x + printable.w - ghostStart) * s}px, #000 ${(printable.x + printable.w - ghostStart) * s}px)`,
    `linear-gradient(to bottom, #000 ${printable.y * s}px, transparent ${printable.y * s}px, transparent ${(printable.y + printable.h) * s}px, #000 ${(printable.y + printable.h) * s}px)`,
  ].join(', ');
  const outsideGhost = drawn.some((element) => element.kind !== 'text' || element.box !== null) && (
    <div class="overflow" aria-hidden="true" style={{ left: `${ghostStart * s}px`, width: `${ghostWidth}px`, height: `${acrossMm * s}px`, maskImage: outside }}>
      <div class="elements" style={{ left: `${-ghostStart * s}px` }}>
        {elements(false)}
      </div>
    </div>
  );

  const warned = new Set(layout.warnings.flatMap((warning) => warning.elements));
  const boxes = state.drawnBoxes.value;

  const label = (
    <div class="label-wrap" style={{ width: `${alongMm * s}px`, height: `${acrossMm * s}px` }}>
      <div class={`label ${media.kind}`} style={{ width: `${alongMm * s}px`, height: `${acrossMm * s}px`, background: colours.tape }}>
        <span class="inset-guide" aria-hidden="true" style={pxRect(layout.guide, s)} />
        <div class="printable" style={pxRect(printable, s)}>
          <div class="elements" style={{ left: `${-printable.x * s}px`, top: `${-printable.y * s}px` }}>
            {elements(true)}
          </div>
        </div>
      </div>
      {outsideGhost}
      {textOverflow}
      {[...warned].map((id) => {
        const box = boxes.get(id);
        return box === undefined ? null : <span key={id} class="warn-outline" aria-hidden="true" style={pxRect(box, s)} />;
      })}
      <SelectionLayer state={state} s={s} acrossMm={acrossMm} manipulate={phone === undefined} typing={typing ? edited.id : null} edited={edited.id} />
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
      // A file dropped beside an Image slot is ignored rather than opened by the browser in place of the app.
      onDragOver={(event) => preventFileDrop(event)}
      onDrop={(event) => preventFileDrop(event)}
      onPointerDown={(event) => {
        // A tap beside the label ends typing; touch browsers keep the keyboard up otherwise.
        if (phone !== undefined && event.target instanceof Element && event.target.closest('.label') === null) {
          text.current?.blur();
        }
        // A press beside every Element (Elements take their own presses) selects nothing.
        if (phone === undefined && event.target instanceof Element && event.target.closest('.label-text') === null) {
          state.select(null);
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
      <input
        ref={picker}
        type="file"
        class="visually-hidden"
        accept={PICTURE_TYPES}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          const id = pictureFor.current;
          if (id !== null) {
            void readPicture(file, state, (source) => state.setPicture(id, source));
          }
        }}
      />
      {phone !== undefined && <Readout state={state} />}
      {state.toast.value !== null && (
        <div class="toast" aria-live="polite">
          {t.t(state.toast.value)}
        </div>
      )}
    </div>
  );
}

/** Keeps a dragged file from being opened by the browser in place of the app; dragged text goes on as usual. */
function preventFileDrop(event: DragEvent): void {
  if (event.dataTransfer?.types.includes('Files') === true) {
    event.preventDefault();
  }
}
