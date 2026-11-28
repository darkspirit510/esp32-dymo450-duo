import type { DeviceInfo } from '../api/DeviceInfo.ts';
import { MEDIA, TAPE_TYPES } from '../media/catalogue.ts';
import type { Media } from '../media/Media.ts';
import type { TapeType } from '../media/TapeType.ts';

/** The Media and Tape type the page opens on. */
export interface Selection {
  readonly media: Media;
  readonly tapeType: TapeType;
}

/**
 * What the page opens on, from Last printed Media in `GET /api/device`: the Media of the `latest`
 * printer, or of the only one with a value, or the catalogue's first entry. A slug no longer in the
 * catalogue falls back silently to the first entry of the same printer, an unknown Tape type to
 * black on white.
 */
export function lastPrintedSelection(lastMedia: DeviceInfo['lastMedia']): Selection {
  const tapeType = TAPE_TYPES.find((type) => type.escC === lastMedia.tape?.tapeType) ?? TAPE_TYPES[0];
  const recorded = (['tape', 'label'] as const).filter((kind) => lastMedia[kind] !== undefined);
  const printer = recorded.find((kind) => kind === lastMedia.latest) ?? recorded[0];
  if (printer === undefined) {
    return { media: MEDIA[0], tapeType };
  }
  const slug = printer === 'tape' ? lastMedia.tape?.media : lastMedia.label;
  const kind = printer === 'tape' ? 'tape' : 'paper';
  const ofPrinter: readonly Media[] = MEDIA.filter((media) => media.kind === kind);
  const media = ofPrinter.find((entry) => entry.id === slug) ?? ofPrinter[0] ?? MEDIA[0];
  return { media, tapeType };
}
