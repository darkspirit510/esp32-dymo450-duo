import { useEffect, useRef } from 'preact/hooks';
import type { DotMask } from '../image/DotMask.ts';
import { paintDots } from '../image/paintDots.ts';

interface DotsCanvasProps {
  mask: DotMask;
  /** The ink, `#rrggbb`; white dots stay transparent. */
  colour: string;
  class: string;
  style?: Readonly<Record<string, string>>;
  /** Its accessible name; without one it is decoration. */
  label?: string;
}

/** A dot mask drawn one canvas pixel per printer dot, scaled by CSS without smoothing: what will print. */
export function DotsCanvas({ mask, colour, class: className, style, label }: DotsCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context !== null && context !== undefined) {
      context.putImageData(new ImageData(paintDots(mask, colour), mask.width, mask.height), 0, 0);
    }
  }, [mask, colour]);
  const role = label === undefined ? { 'aria-hidden': true as const } : { role: 'img' as const, 'aria-label': label };
  return <canvas ref={canvas} class={className} width={mask.width} height={mask.height} style={style} {...role} />;
}
