import type { PlacedImage } from './PlacedImage.ts';

/** One Image as laid out, in mm (see `Layout` for the axes): its box, and its picture drawn inside it. */
export interface ImageLayout {
  /** The Image Element's id. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The picture contained and centred in the box, or `null` for an empty slot, which prints nothing. */
  readonly picture: PlacedImage | null;
}
