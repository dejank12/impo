import { describe, it, expect } from 'vitest';
import { summariseCoverage } from './coverageSummary';
import type { PageColorResult } from './types';

const P = (n: number, isColor: boolean, c: number, m: number, y: number, k: number): PageColorResult =>
  ({ pageNumber: n, isColor, colorPixelRatio: 0, cyan: c, magenta: m, yellow: y, black: k }) as PageColorResult;

describe('summariseCoverage', () => {
  it('averages every measured page, and colour / black-only pages apart', () => {
    const s = summariseCoverage([P(1, true, 20, 10, 30, 10), P(2, false, 0, 0, 0, 6), P(3, false, 0, 0, 0, 2)])!;
    expect(s.all).toMatchObject({ cyan: 20 / 3, black: 6 });
    expect(s.all.total).toBeCloseTo((70 + 6 + 2) / 3, 9);
    expect(s.color).toMatchObject({ cyan: 20, total: 70 });
    expect(s.bw).toMatchObject({ black: 4, total: 4 });
    expect(s.heaviest?.page).toBe(1);
  });

  it('skips pages with no measurement and falls back to kInk for K', () => {
    const k = { pageNumber: 2, isColor: false, colorPixelRatio: 0, kInk: 0.05 } as PageColorResult;
    const none = { pageNumber: 3, isColor: false, colorPixelRatio: 0 } as PageColorResult;
    const s = summariseCoverage([P(1, false, 0, 0, 0, 15), k, none])!;
    expect(s.pages.map(p => p.page)).toEqual([1, 2]);
    expect(s.all.black).toBeCloseTo(10, 9);
    expect(s.color).toBeNull();
  });

  it('returns null when nothing was measured', () => {
    expect(summariseCoverage(null)).toBeNull();
    expect(summariseCoverage([{ pageNumber: 1, isColor: false, colorPixelRatio: 0 } as PageColorResult])).toBeNull();
  });
});
