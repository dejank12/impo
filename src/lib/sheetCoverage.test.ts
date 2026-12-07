import { describe, it, expect } from 'vitest';
import { sheetCoverage, pagesThatFit, HP_MAX_SHEET, isHpMaxSheet, samePage } from './sheetCoverage';
import { measureCmykSamples } from './inkAnalysis';
import { pageCoverage } from './coverageSummary';
import type { PageColorResult } from './types';

const A4 = { cyan: 10, magenta: 5, yellow: 5, black: 20, total: 40, epm: { cyan: 30, magenta: 25, yellow: 25, total: 80 } };

describe('coverage on the sheet (dk, 2026-12-07)', () => {
  it('scales by n × page area / sheet area, CMYK and EPM alike', () => {
    const s = sheetCoverage(A4, 210, 297, 4, HP_MAX_SHEET.w, HP_MAX_SHEET.h)!;
    const r = (4 * 210 * 297) / (750 * 530);
    expect(s.ratio).toBeCloseTo(r, 12);
    expect(s.cov.total).toBeCloseTo(40 * r, 12);
    expect(s.cov.black).toBeCloseTo(20 * r, 12);
    expect(s.cov.epm.total).toBeCloseTo(80 * r, 12);
  });

  it('knows the HP reference sheet and the same page either way round', () => {
    expect(isHpMaxSheet(530, 750)).toBe(true);
    expect(isHpMaxSheet(640, 530)).toBe(false);
    expect(samePage(210.0016, 297, 297, 210)).toBe(true);
    expect(samePage(205, 295, 210, 297)).toBe(false);
  });

  it('gives nothing for an empty sheet or no pages', () => {
    expect(sheetCoverage(A4, 210, 297, 0, 750, 530)).toBeNull();
    expect(sheetCoverage(A4, 0, 297, 4, 750, 530)).toBeNull();
  });

  it('counts pages that fit either way round', () => {
    expect(pagesThatFit(210, 297, 750, 530)).toBe(4);
    expect(pagesThatFit(800, 600, 750, 530)).toBe(0);
    expect(pagesThatFit(210.0016, 297.0011, 210, 297)).toBe(1);
  });
});

describe('EPM per pixel', () => {
  // One pixel of K 100 % on its own, one of C 60 + K 60, one of white.
  const px = new Uint8Array([0, 0, 0, 255, 153, 0, 0, 153, 0, 0, 0, 0]);
  const m = measureCmykSamples(px, 4);

  it('builds K from C, M and Y, capped at 100 % per pixel', () => {
    // C: min(100, 0+100) + min(100, 60+60) + 0 = 200 over 3 pixels.
    expect(m.epmCyanPct).toBeCloseTo(200 / 3, 6);
    // M and Y carry only the K: (100 + 60 + 0) / 3.
    expect(m.epmMagentaPct).toBeCloseTo(160 / 3, 6);
    expect(m.epmYellowPct).toBeCloseTo(160 / 3, 6);
  });

  it('is lower than capping the page averages would say', () => {
    const averaged = Math.min(100, m.cyanPct + m.blackPct);
    expect(m.epmCyanPct).toBeLessThanOrEqual(averaged + 1e-9);
  });

  it('falls back to capping the page figures when the pixels were not measured', () => {
    const p = pageCoverage({ pageNumber: 1, isColor: false, colorPixelRatio: 0, cyan: 0, magenta: 0, yellow: 0, black: 12 } as PageColorResult);
    expect(p.epm).toEqual({ cyan: 12, magenta: 12, yellow: 12, total: 36 });
  });
});
