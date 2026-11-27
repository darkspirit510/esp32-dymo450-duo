import { FONT_FAMILIES } from '../design/FontFamily.ts';
import { cssFont } from '../render/cssFont.ts';
import './fonts.css';

/**
 * Loads all eight bundled faces. Text is measured and drawn only after this resolves, so a
 * fallback font never reaches a label. Rejects when a face fails to load.
 */
export async function loadBundledFonts(): Promise<void> {
  const faces = FONT_FAMILIES.flatMap((family) =>
    [false, true].flatMap((bold) => [false, true].map((italic) => cssFont({ family, bold, italic }, 16))),
  );
  // `load` resolves to no faces (and `check` to true) when no @font-face matches, so count what loaded.
  const loaded = await Promise.all(faces.map((face) => document.fonts.load(face)));
  const missing = faces.filter((_face, i) => (loaded[i]?.length ?? 0) === 0);
  if (missing.length > 0) {
    throw new Error(`bundled fonts not loaded: ${missing.join(', ')}`);
  }
}
