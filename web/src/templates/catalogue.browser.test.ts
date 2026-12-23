import { beforeAll, describe, expect, it } from 'vitest';
import type { DesignElement } from '../design/DesignElement.ts';
import { FitModel } from '../design/FitModel.ts';
import { NEW_TAPE_LENGTH } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { LANGUAGES } from '../i18n/languages.ts';
import { mediaById } from '../media/catalogue.ts';
import { localized } from '../media/localized.ts';
import { CanvasTextMeasure } from '../render/CanvasTextMeasure.ts';
import { templateDesign, templateField, TEMPLATES } from './catalogue.ts';

/*
 * The authoring rules, checked with the real subset fonts: every Template filled in with its Examples (and its
 * prefills) fits without a warning, and no Text is drawn below 5.5 pt, in every UI language.
 */

beforeAll(async () => {
  await loadBundledFonts();
});

const SMALLEST_PT = 5.5;
const fitModel = new FitModel(new CanvasTextMeasure());
const bound = TEMPLATES.filter((template) => template.media !== null);

describe.each(LANGUAGES.map((language) => language.code))('Templates filled with their Examples in %s', (language) => {
  it.each(bound.map((template) => [template.id, template] as const))('%s fits without a warning', (_, template) => {
    const media = mediaById(template.media!);
    const seeded = templateDesign(template, media, NEW_TAPE_LENGTH);
    const elements = seeded.elements.map((element): DesignElement => {
      const example = element.field === undefined ? undefined : templateField(element.field)?.example;
      if (example === undefined) {
        return element;
      }
      if (element.kind === 'text') {
        return { ...element, text: localized(example, language) };
      }
      if (element.kind === 'barcode') {
        return { ...element, data: localized(example, language) };
      }
      return element;
    });

    const layout = fitModel.layout({ ...seeded, elements }, media, language);

    expect(layout.warnings).toEqual([]);
    expect(layout.texts.filter((text) => !text.empty).every((text) => text.drawnSizePt >= SMALLEST_PT)).toBe(true);
  });
});
