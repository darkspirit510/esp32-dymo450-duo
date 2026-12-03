import type { Design } from './Design.ts';

/**
 * [Default] The Design used when there is no Draft. Matches DYMO's Arial 12 pt default;
 * Fit is what DYMO's observed tape behaviour used. A Fixed length starts at the 4 cm minimum.
 */
export const NEW_DESIGN: Design = Object.freeze({
  text: '',
  font: 'Arimo',
  bold: false,
  italic: false,
  underline: false,
  sizePt: 12,
  fit: 'fit',
  horizontalAlign: 'center',
  verticalAlign: 'middle',
  tapeLength: Object.freeze({ mode: 'auto', fixedCm: 4 }),
  image: null,
});
