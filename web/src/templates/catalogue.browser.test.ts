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

/** "About 1 mm": a little under, since the spec's own Return address box sits 0.98 mm inside. */
const EDGE_MM = 0.95;
// The spool Template is left out: its cut Line runs across the printable height and its halves start 0.5 mm in (#104).
const EDGED = bound.filter((template) => template.id !== 'paper-54x101-filament-spools');

describe('Bound Templates other than the spools', () => {
  it.each(EDGED.map((template) => [template.id, template] as const))('%s keeps every box about 1 mm inside the printable edge', (_, template) => {
    const media = mediaById(template.media!);
    const design = templateDesign(template, media, NEW_TAPE_LENGTH);
    const area = fitModel.layout(design, media, 'en').printableArea;

    for (const element of design.elements) {
      const box = element.box;
      expect(box, element.id).not.toBeNull();
      if (box === null) {
        continue;
      }
      expect(box.x - area.x, element.id).toBeGreaterThanOrEqual(EDGE_MM);
      expect(box.y - area.y, element.id).toBeGreaterThanOrEqual(EDGE_MM);
      expect(area.x + area.w - (box.x + box.w), element.id).toBeGreaterThanOrEqual(EDGE_MM);
      expect(area.y + area.h - (box.y + box.h), element.id).toBeGreaterThanOrEqual(EDGE_MM);
    }
  });
});
