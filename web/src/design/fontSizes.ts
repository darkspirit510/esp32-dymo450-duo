/** DYMO's 16 font sizes, offered in the size picker. */
export const FONT_SIZES_PT = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72] as const;

/**
 * A+ (`1`) goes to the next offered size above `pt`, A− (`-1`) to the next one below.
 * Sizes between steps, such as a fitted 22.3 pt, step to their neighbours; the ends stop.
 */
export function stepFontSize(pt: number, direction: 1 | -1): number {
  const smallest = FONT_SIZES_PT[0];
  const largest = FONT_SIZES_PT[FONT_SIZES_PT.length - 1] ?? smallest;
  if (direction === 1) {
    return FONT_SIZES_PT.find((size) => size > pt) ?? largest;
  }
  return FONT_SIZES_PT.findLast((size) => size < pt) ?? smallest;
}
