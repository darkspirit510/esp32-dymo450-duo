import { describe, expect, it } from 'vitest';
import { screenLayout } from './screenLayout.ts';

describe('screenLayout', () => {
  it('lays a phone out as the phone layout in both orientations', () => {
    expect(screenLayout(390, 844)).toBe('phone-portrait');
    expect(screenLayout(844, 390)).toBe('phone-landscape');
    expect(screenLayout(360, 640)).toBe('phone-portrait');
  });

  it('switches on the shorter side being below 600 CSS px', () => {
    expect(screenLayout(599, 900)).toBe('phone-portrait');
    expect(screenLayout(900, 599)).toBe('phone-landscape');
    expect(screenLayout(600, 900)).toBe('workbench');
    expect(screenLayout(900, 600)).toBe('workbench');
  });

  it('keeps the Workbench on larger screens, including iPad mini portrait', () => {
    expect(screenLayout(744, 1133)).toBe('workbench');
    expect(screenLayout(1133, 744)).toBe('workbench');
    expect(screenLayout(1032, 1376)).toBe('workbench');
    expect(screenLayout(1440, 900)).toBe('workbench');
  });

  it('counts a square phone viewport as portrait', () => {
    expect(screenLayout(500, 500)).toBe('phone-portrait');
  });
});
