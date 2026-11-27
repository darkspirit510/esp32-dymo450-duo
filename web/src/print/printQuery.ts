import { mediaDots } from '../media/dots.ts';
import type { PrintQueryInput } from './PrintQueryInput.ts';

/**
 * The query string of `POST /api/print`: `printer`, `bytesPerRow`, `rows`, `copies`, `media`,
 * then `tapeType` (the `ESC C` code) on tape or `pageLength` (dots, for `ESC L`) on paper.
 */
export function printQuery(input: PrintQueryInput): string {
  const { media, raster, copies, tapeType } = input;
  const params = new URLSearchParams({
    printer: media.kind === 'tape' ? 'tape' : 'label',
    bytesPerRow: String(raster.bytesPerRow),
    rows: String(raster.rows),
    copies: String(copies),
    media: media.id,
  });
  if (media.kind === 'tape') {
    params.set('tapeType', String(tapeType.escC));
  } else {
    params.set('pageLength', String(mediaDots(media).pageLength));
  }
  return params.toString();
}
