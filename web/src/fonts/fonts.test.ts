import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FONT_FAMILIES } from '../design/FontFamily.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const css = readFileSync(here('./fonts.css'), 'utf8');

interface Face {
  family: string;
  weight: string;
  style: string;
  url: string;
}

function faces(): Face[] {
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body = '']) => {
    const field = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1]?.trim() ?? '';
    return {
      family: field('font-family').replaceAll("'", ''),
      weight: field('font-weight'),
      style: field('font-style'),
      url: /url\('([^']+)'\)/.exec(body)?.[1] ?? '',
    };
  });
}

describe('bundled fonts', () => {
  it('declares regular, bold, italic and bold italic for each family the font picker offers', () => {
    const declared = faces().map((face) => `${face.family} ${face.weight} ${face.style}`);

    expect(declared.sort()).toEqual(
      FONT_FAMILIES.flatMap((family) => [
        `${family} 400 normal`,
        `${family} 700 normal`,
        `${family} 400 italic`,
        `${family} 700 italic`,
      ]).sort(),
    );
  });

  it('points every face at a WOFF2 file in this folder', () => {
    for (const face of faces()) {
      const bytes = readFileSync(here(face.url));
      expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('wOF2');
    }
  });

  it('stays at about 84 KB for both families', () => {
    const total = faces().reduce((sum, face) => sum + statSync(here(face.url)).size, 0);

    expect(total).toBeGreaterThan(70 * 1024);
    expect(total).toBeLessThan(90 * 1024);
  });

  it("ships each family's OFL.txt", () => {
    for (const slug of ['arimo', 'archivo-narrow']) {
      const licence = here(`../../public/licences/${slug}/OFL.txt`);
      expect(existsSync(licence)).toBe(true);
      expect(readFileSync(licence, 'utf8')).toContain('SIL Open Font License, Version 1.1');
    }
  });
});
