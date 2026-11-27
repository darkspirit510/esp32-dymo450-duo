/** The two bundled font families; the font picker offers exactly these. */
export const FONT_FAMILIES = ['Arimo', 'Archivo Narrow'] as const;

export type FontFamily = (typeof FONT_FAMILIES)[number];
