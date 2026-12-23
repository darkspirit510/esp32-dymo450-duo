import { useEffect, useRef, useState } from 'preact/hooks';
import type { Box } from '../design/Box.ts';
import type { DesignElement } from '../design/DesignElement.ts';
import { useI18n } from '../i18n/I18nContext.ts';
import { handlesFor, isCorner, moveBox, resizeBox, type Handle } from './dragBox.ts';
import { Icon } from './Icon.tsx';
import { pxRect } from './pxRect.ts';
import { readPicture } from './readPicture.ts';
import { snapMove, snapResize, snapTargets, snapToleranceMm, type Snapped, type SnapTargets } from './snap.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

/** Below this distance a press is a tap, in CSS px. */
const DRAG_THRESHOLD_PX = { mouse: 3, touch: 8 } as const;
/** A hit area is at least this big on each side, so a thin Line can be grabbed, in CSS px. */
const MIN_HIT_PX = 10;
const NO_GUIDES: SnapTargets = { x: [], y: [] };

/** Tells one drag's edits from the next, so each drag is one Undo step. */
let nextGesture = 1;

interface SelectionLayerProps {
  state: WorkbenchState;
  /** CSS px per mm. */
  s: number;
  /** The label across, in mm. */
  acrossMm: number;
  /** Drags and handles (mouse and trackpad); without, a tap only selects (the phone, until #108). */
  manipulate: boolean;
  /** The Text whose box has the caret: its hit area lets presses through to the text. */
  typing: string | null;
  /** The Text the textarea edits. On the phone a tap goes straight to it, so it gets no hit area. */
  edited: string;
}

/**
 * Over the label, in list order (last on top): an invisible hit area per Element, the selection frame and the
 * pink snapping guides. Pressing an Element selects it, dragging moves it, a handle resizes it; a tap on the
 * selected Text starts typing, one on a selected empty Image slot opens the file picker. A Locked Element shows a dashed grey frame with a padlock badge and no handles,
 * and a drag on it moves nothing but shows the toast. Alt bypasses snapping. A picture dropped on an Image goes
 * into it. Never printed.
 */
export function SelectionLayer({ state, s, acrossMm, manipulate, typing, edited }: SelectionLayerProps) {
  const t = useI18n();
  const [guides, setGuides] = useState<SnapTargets | null>(null);
  // Stops the drag in progress, if any, so a canvas that goes away mid-drag leaves no listeners behind.
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);
  const boxes = state.drawnBoxes.value;
  const selected = state.selectedElement.value;
  const selectedBox = selected === null ? undefined : boxes.get(selected.id);

  const press = (event: PointerEvent, element: DesignElement, handle: Handle | null) => {
    if (event.button !== 0) {
      return;
    }
    // On the phone a swipe that starts on an Element still scrolls long tape.
    if (manipulate) {
      event.preventDefault();
    }
    event.stopPropagation();
    stopDrag.current?.();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const wasSelected = state.selected.value === element.id;
    state.select(element.id);
    const pointer = event.pointerType === 'mouse' ? 'mouse' : 'touch';
    const start = state.boxOf(element);
    const layout = state.layout.value;
    const others = [...boxes].filter(([id]) => id !== element.id).map(([, box]) => box);
    const targets = snapTargets({ length: layout.length, across: acrossMm, printableArea: layout.printableArea, guide: layout.guide, others });
    const tolerance = snapToleranceMm(pointer, s);
    const run = `drag:${nextGesture++}`;
    let dragging = false;

    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== event.pointerId || !manipulate) {
        return;
      }
      const dxPx = moved.clientX - event.clientX;
      const dyPx = moved.clientY - event.clientY;
      if (!dragging) {
        if (Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD_PX[pointer]) {
          return;
        }
        dragging = true;
        if (element.locked) {
          state.refuseLocked();
        }
      }
      if (element.locked) {
        return;
      }
      const snapped = place(start, handle, element, dxPx / s, dyPx / s, moved.altKey ? null : { targets, tolerance });
      setGuides(snapped.guides);
      state.placeElement(element.id, snapped.box, run);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stopDrag.current = null;
    };
    const end = (ended: PointerEvent) => {
      if (ended.pointerId !== event.pointerId) {
        return;
      }
      stop();
      setGuides(null);
      if (!dragging && wasSelected && handle === null && ended.type === 'pointerup') {
        state.tapSelected();
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    stopDrag.current = stop;
  };

  return (
    <div class="selection-layer">
      {state.design.value.elements.map((element) => {
        const box = boxes.get(element.id);
        if (box === undefined || (!manipulate && element.id === edited)) {
          return null;
        }
        return (
          <div
            key={element.id}
            class="hit"
            data-hit={element.id}
            style={{
              ...pxRect(hitBox(box, s), s),
              pointerEvents: typing === element.id ? 'none' : undefined,
              touchAction: manipulate ? undefined : 'pan-x pan-y',
            }}
            onPointerDown={(event) => press(event, element, null)}
            {...(element.kind === 'image' && {
              // A picture dropped on an Image fills its slot or replaces its picture, and selects it.
              onDragOver: (event: DragEvent) => event.preventDefault(),
              onDrop: (event: DragEvent) => {
                event.preventDefault();
                event.stopPropagation();
                state.select(element.id);
                void readPicture(event.dataTransfer?.files[0], state, (source) => state.setPicture(element.id, source));
              },
            })}
          />
        );
      })}
      {selected !== null && selectedBox !== undefined && (
        <div class={`selection${selected.locked ? ' locked' : ''}`} style={pxRect(selectedBox, s)}>
          {selected.locked ? (
            <span class="locked-badge">
              <Icon name="lock" />
              {t.t('canvas.locked')}
            </span>
          ) : (
            manipulate &&
            handlesFor(selected).map((handle) => (
              <span
                key={handle}
                class={`handle handle-${handle}`}
                data-handle={handle}
                title={t.t('canvas.handle')}
                onPointerDown={(event) => press(event, selected, handle)}
              />
            ))
          )}
        </div>
      )}
      {guides?.x.map((x) => (
        <span key={`x${x}`} class="snap-guide along" style={{ left: `${x * s}px`, height: `${acrossMm * s}px` }} />
      ))}
      {guides?.y.map((y) => (
        <span key={`y${y}`} class="snap-guide across" style={{ top: `${y * s}px`, width: `${state.layout.value.length * s}px` }} />
      ))}
    </div>
  );
}

/**
 * The box a drag or a handle makes from `start`, moved or resized by `dx`, `dy` mm and snapped unless `snap` is
 * `null` (Alt). Corners of an Image or QR code keep the aspect ratio and don't snap.
 */
function place(
  start: Box,
  handle: Handle | null,
  element: DesignElement,
  dx: number,
  dy: number,
  snap: { readonly targets: SnapTargets; readonly tolerance: number } | null,
): Snapped {
  if (handle === null) {
    const moved = moveBox(start, dx, dy);
    return snap === null ? { box: moved, guides: NO_GUIDES } : snapMove(moved, snap.targets, snap.tolerance);
  }
  const keepAspect = (element.kind === 'image' || element.kind === 'barcode') && isCorner(handle);
  const resized = resizeBox(start, handle, dx, dy, { keepAspect });
  return snap === null || keepAspect ? { box: resized, guides: NO_GUIDES } : snapResize(resized, handle, snap.targets, snap.tolerance);
}

/** `box` grown about its centre to at least the smallest hit area, in mm. */
function hitBox(box: Box, s: number): Box {
  const min = MIN_HIT_PX / s;
  const w = Math.max(box.w, min);
  const h = Math.max(box.h, min);
  return { x: box.x - (w - box.w) / 2, y: box.y - (h - box.h) / 2, w, h };
}
