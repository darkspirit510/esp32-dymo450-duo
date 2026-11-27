import type { FontSpec } from './FontSpec.ts';
import type { LineMetrics } from './LineMetrics.ts';

/** Measures text for the FitModel. The browser backs it with a canvas; tests inject a fake. */
export interface TextMeasure {
  measure(line: string, font: FontSpec): LineMetrics;
}
