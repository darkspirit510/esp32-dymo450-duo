import { decodeImageFile } from '../image/decodeImageFile.ts';
import type { RgbaImage } from '../raster/rasterize.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

/** What the file picker offers; on a phone it also offers the camera and the photo library. */
export const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml';

/**
 * Decodes a picked or dropped file and hands its pixels to `put`; a file the browser can't read says so and
 * changes nothing. No file (the picker was cancelled) does nothing at all.
 */
export async function readPicture(file: File | undefined, state: WorkbenchState, put: (source: RgbaImage) => void): Promise<void> {
  if (file === undefined) {
    return;
  }
  let source: RgbaImage;
  try {
    source = await decodeImageFile(file);
  } catch {
    state.rejectImage();
    return;
  }
  put(source);
}
