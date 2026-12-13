import { describe, it, expect } from 'vitest';
import { pagesOfSheets, pitstopRanges } from './pageLists';
import { parsePageList } from './pageLists';
import { composeSheets } from './inkAnalysis';
import { PageColorResult, SheetColorResult } from './types';

const sheet = (n: number, isColor: boolean, pages: number[]): SheetColorResult =>
  ({ sheetNumber: n, isColor, pages });

describe('pitstopRanges', () => {
  it('collapses runs and drops the spaces PitStop does not want', () => {
    expect(pitstopRanges([1, 2, 3, 7, 9, 10])).toBe('1-3,7,9-10');
  });

  it('sorts and de-duplicates', () => {
    expect(pitstopRanges([5, 1, 2, 2, 1])).toBe('1-2,5');
  });

  it('is empty for no pages', () => {
    expect(pitstopRanges([])).toBe('');
  });
});

describe('pagesOfSheets', () => {
  it('returns every page riding on a colour sheet, not just the inked ones', () => {
    // Page 4 is K-only but shares sheet 2 with colour page 3: it prints colour.
    const sheets = [sheet(1, false, [1, 2]), sheet(2, true, [3, 4])];
    expect(pagesOfSheets(sheets, true, 4)).toEqual([3, 4]);
    expect(pagesOfSheets(sheets, false, 4)).toEqual([1, 2]);
  });

  it('clamps saddle-stitch padding away', () => {
    // 94 pages padded to 96 — pages 95 and 96 do not exist in the file.
    const pages: PageColorResult[] = Array.from({ length: 94 }, (_, i) => ({
      pageNumber: i + 1,
      isColor: i === 0,
    } as PageColorResult));
    const sheets = composeSheets(pages, 'saddle-stitch');
    const all = [...pagesOfSheets(sheets, true, 94), ...pagesOfSheets(sheets, false, 94)];
    expect(Math.max(...all)).toBe(94);
    expect(all.length).toBe(94);
  });
});

describe('parsePageList', () => {
  it('reads ranges, spaces, semicolons and en dashes', () => {
    expect(parsePageList('21-24, 27;28 30\u201329', 84)).toEqual({ pages: [21, 22, 23, 24, 27, 28, 29, 30], bad: [], over: [] });
  });
  it('reports what is not a page and pages past the end', () => {
    expect(parsePageList('5, x, 0, 83-86', 84)).toEqual({ pages: [5, 83, 84], bad: ['x', '0'], over: [85, 86] });
  });
  it('empty text is no pages', () => {
    expect(parsePageList('  ', 10)).toEqual({ pages: [], bad: [], over: [] });
  });
});
