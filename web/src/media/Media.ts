import type { PaperMedia } from './PaperMedia.ts';
import type { TapeMedia } from './TapeMedia.ts';

/** One entry of the Media catalogue. `kind` also picks the printer. */
export type Media = TapeMedia | PaperMedia;
