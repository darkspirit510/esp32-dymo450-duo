/** Room left around the label inside the work area, per side, in CSS px. */
const WORK_PADDING_PX = 40;
/** A long tape is never drawn thinner than this across, so it stays easy to type on; it scrolls sideways instead. */
const MIN_ACROSS_PX = 96;
const MAX_PX_PER_MM = 10;
/** Ruler numbers need about this much room each. */
const LABEL_ROOM_PX = 24;

export type RulerTick = {
  readonly mm: number;
  /** Distance from the label edge in CSS px. */
  readonly px: number;
  /** `major` every cm, `half` every 5 mm, `minor` in between. */
  readonly kind: 'major' | 'half' | 'minor';
  /** The cm number shown at this tick, or `null`. */
  readonly label: string | null;
};

/**
 * The cm ruler along one edge of the label, from 0 at the label's edge. Ticks thin out from every mm
 * to every 5 mm or every cm, and numbers from every cm to every 5 or 10 cm, as the zoom shrinks.
 */
export function rulerTicks(lengthMm: number, pxPerMm: number): RulerTick[] {
  const stepMm = pxPerMm >= 3 ? 1 : pxPerMm >= 0.6 ? 5 : 10;
  const labelEveryMm = [10, 50, 100].find((mm) => mm * pxPerMm >= LABEL_ROOM_PX) ?? 500;
  const ticks: RulerTick[] = [];
  for (let mm = 0; mm <= lengthMm + 1e-9; mm += stepMm) {
    ticks.push({
      mm,
      px: mm * pxPerMm,
      kind: mm % 10 === 0 ? 'major' : mm % 5 === 0 ? 'half' : 'minor',
      label: mm % labelEveryMm === 0 ? String(mm / 10) : null,
    });
  }
  return ticks;
}

/**
 * CSS px per mm for the label on the canvas: the whole label fits the work area, but a long tape keeps
 * a usable height (and scrolls sideways), and small labels stop growing at 10 px per mm.
 */
export function canvasScale(alongMm: number, acrossMm: number, areaWidthPx: number, areaHeightPx: number): number {
  const width = Math.max(0, areaWidthPx - 2 * WORK_PADDING_PX);
  const height = Math.max(0, areaHeightPx - 2 * WORK_PADDING_PX);
  const fits = Math.min(width / alongMm, height / acrossMm);
  return Math.min(MAX_PX_PER_MM, Math.max(fits, MIN_ACROSS_PX / acrossMm));
}
