import type { ComponentChildren } from 'preact';
import type { RgbaImage } from '../raster/rasterize.ts';
import { PICTURE_TYPES, readPicture } from './readPicture.ts';
import type { WorkbenchState } from './WorkbenchState.ts';

interface PictureButtonProps {
  state: WorkbenchState;
  /** The button's accessible name and tooltip. */
  name: string;
  /** What it shows; the name by default. */
  children?: ComponentChildren;
  /** Gets the decoded picture; a file the browser can't read never reaches it. */
  onPicture: (source: RgbaImage) => void;
}

/** A button that opens the file picker for a picture. Cancelling the picker does nothing. */
export function PictureButton({ state, name, children, onPicture }: PictureButtonProps) {
  return (
    <label class="btn file-button" title={name}>
      <input
        type="file"
        class="visually-hidden"
        accept={PICTURE_TYPES}
        aria-label={name}
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          // Cleared, so picking the same file again still reports a change.
          input.value = '';
          void readPicture(file, state, onPicture);
        }}
      />
      {children ?? name}
    </label>
  );
}
