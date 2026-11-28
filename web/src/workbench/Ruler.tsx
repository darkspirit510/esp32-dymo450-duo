import { rulerTicks } from './canvasGeometry.ts';

/** Ruler thickness in CSS px. */
export const RULER_PX = 22;
const TICK_PX = { major: 10, half: 6, minor: 3 } as const;

interface RulerProps {
  orientation: 'along' | 'across';
  lengthMm: number;
  pxPerMm: number;
}

/** A cm ruler beside the label, 0 at the label's edge: along the top edge, or across the left one. */
export function Ruler({ orientation, lengthMm, pxPerMm }: RulerProps) {
  const length = lengthMm * pxPerMm;
  const along = orientation === 'along';
  const ticks = rulerTicks(lengthMm, pxPerMm);
  return (
    <svg
      class={`ruler ruler-${orientation}`}
      data-testid={`ruler-${orientation}`}
      width={along ? length + 1 : RULER_PX}
      height={along ? RULER_PX : length + 1}
      aria-hidden="true"
    >
      {ticks.map((tick) => {
        const p = Math.round(tick.px) + 0.5;
        const size = TICK_PX[tick.kind];
        return (
          <g key={tick.mm}>
            {along ? (
              <line x1={p} x2={p} y1={RULER_PX} y2={RULER_PX - size} />
            ) : (
              <line y1={p} y2={p} x1={RULER_PX} x2={RULER_PX - size} />
            )}
            {tick.label !== null &&
              (along ? (
                <text x={p + 2} y={9}>
                  {tick.label}
                </text>
              ) : (
                <text x={9} y={p + 2} transform={`rotate(90 9 ${p + 2})`}>
                  {tick.label}
                </text>
              ))}
          </g>
        );
      })}
    </svg>
  );
}
