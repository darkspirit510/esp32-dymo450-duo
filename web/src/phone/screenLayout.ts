/** The phone layout applies below this shorter viewport side, in CSS px. */
export const PHONE_MAX_SHORT_SIDE_PX = 600;

export type ScreenLayout = 'workbench' | 'phone-portrait' | 'phone-landscape';

/**
 * Which layout a viewport gets: the phone layout when its shorter side is below 600 CSS px, in both
 * orientations; larger screens, including iPad mini portrait (744 px), keep the Workbench.
 */
export function screenLayout(width: number, height: number): ScreenLayout {
  if (Math.min(width, height) >= PHONE_MAX_SHORT_SIDE_PX) {
    return 'workbench';
  }
  return width > height ? 'phone-landscape' : 'phone-portrait';
}
