import { describe, it, expect } from 'vitest';
import { defaultFill, fillsFor, pageInks, planPressSheets, type PressJob } from './pressSheets';
import { countsInRounds, runSheets } from './calculations';
import type { BindingType, PageColorResult } from './types';

const K = { cyan: 0, magenta: 0, yellow: 0, black: 5 };
const page = (n: number, inks = ''): PageColorResult => ({
  pageNumber: n, isColor: /[CMY]/.test(inks), colorPixelRatio: 0,
  ...(inks ? { cyan: +inks.includes('C'), magenta: +inks.includes('M'), yellow: +inks.includes('Y'), black: +inks.includes('K') } : K),
}) as PageColorResult;
const book = (n: number, col: Record<number, string> = {}) => Array.from({ length: n }, (_, i) => page(i + 1, col[i + 1]));
const job = (o: Partial<PressJob>): PressJob =>
  ({ binding: 'cut-flat', pagesPerSide: 4, ppp: 1, offset: false, duplex: true, runSize: 1, ...o });
const labels = (p: ReturnType<typeof planPressSheets>) => p!.sheets.map(s => s.label);

describe('pageInks', () => {
  it('counts the inks the page really has', () => {
    expect(pageInks(page(1, 'CK'))).toEqual(['C', 'K']);
    expect(pageInks(page(1, 'CMY'))).toEqual(['C', 'M', 'Y']);
    expect(pageInks(page(1))).toEqual(['K']);
  });
  it('a blank page has none; a colour page without separations counts as four', () => {
    expect(pageInks({ ...page(1), black: 0 })).toEqual([]);
    expect(pageInks({ pageNumber: 1, isColor: true, colorPixelRatio: 1 } as PageColorResult)).toHaveLength(4);
  });
});

describe('planPressSheets', () => {
  it('cut work in order: odd pages on the front, even behind', () => {
    const p = planPressSheets(book(16, { 3: 'CMYK', 10: 'CK' }), job({}), 'order')!;
    expect(p.sheets[0]).toMatchObject({ front: [1, 3, 5, 7], back: [2, 4, 6, 8], label: '4/1' });
    expect(p.sheets[1]).toMatchObject({ front: [9, 11, 13, 15], back: [10, 12, 14, 16], label: '2/1' });
    expect(p.groups.map(g => [g.label, g.inks])).toEqual([['4/1', ['CMYK/K']], ['2/1', ['CK/K']]]);
  });
  it('cut and stack: each place runs down through the sheets', () => {
    const p = planPressSheets(book(16), job({}), 'stack')!;
    expect(p.sheets[0].front).toEqual([1, 5, 9, 13]);
    expect(p.sheets[1].back).toEqual([4, 8, 12, 16]);
  });
  it('inks of different pages on a side add up: C + M + K = 3', () => {
    expect(labels(planPressSheets(book(8, { 1: 'CK', 3: 'MK', 2: 'CMYK' }), job({}), 'order'))).toEqual(['4/3']);
  });
  it('rounds with pairs: a sheet carries leaf i and leaf i + S', () => {
    const p = planPressSheets(book(100), job({ binding: 'perfect', pagesPerSide: 8, ppp: 2, runSize: 500 }))!;
    expect(p.fill).toBe('same');
    expect(p.sheets).toHaveLength(25);
    expect(p.sheets[0].front).toEqual([1, 51]);
    expect(p.repeats).toBe(125);
  });
  it('digital saddle stitch: every 4-page sheet lies outer pair up', () => {
    const p = planPressSheets(book(16, { 1: 'CMYK' }), job({ binding: 'saddle-stitch', ppp: 2 }))!;
    expect(p.sheets[0]).toMatchObject({ front: [1, 3, 14, 16], back: [2, 4, 13, 15], label: '4/1' });
    expect(p.sheets[1].label).toBe('1/1');
  });
  it('offset 16-page signature: the outer form is 1 4 5 8 9 12 13 16', () => {
    const p = planPressSheets(book(32), job({ binding: 'perfect-sawing', ppp: 2, pagesPerSide: 8, offset: true, signatureSizes: [16, 16] }))!;
    expect(p.sheets[0].front).toEqual([1, 4, 5, 8, 9, 12, 13, 16]);
    expect(p.sheets[1].back).toEqual([18, 19, 22, 23, 26, 27, 30, 31]);
  });
  it('the sewn sets decide which pages meet', () => {
    const at = (signatureSizes: number[]) =>
      planPressSheets(book(32), job({ binding: 'hardcover', ppp: 2, pagesPerSide: 4, signatureSizes }))!.sheets[0];
    expect(at([16, 16]).front).not.toEqual(at([32]).front);
  });
  it('folded work on digital opens with the same pages on every place, on offset with different ones (v4.29)', () => {
    for (const binding of ['perfect-sawing', 'hardcover', 'saddle-stitch'] as const) {
      const j = { binding, ppp: 2, pagesPerSide: 8, duplex: true, runSize: 500, signatureSizes: binding === 'saddle-stitch' ? undefined : [...Array(38).fill(16), 20] };
      const digital = planPressSheets(book(628), job({ ...j, offset: false }))!;
      expect([digital.fill, digital.sheets.length, digital.repeats]).toEqual(['same', 157, 125]);
      expect(digital.groups.reduce((a, g) => a + g.sheets.length, 0)).toBe(157);
      expect(planPressSheets(book(628), job({ ...j, offset: true }))!.fill).toBe('order');
    }
  });
  it('padding prints nothing, one-sided work has no back', () => {
    expect(planPressSheets(book(9), job({}), 'order')!.sheets[1]).toMatchObject({ front: [9], back: [], label: '1/0' });
    expect(labels(planPressSheets(book(8), job({ duplex: false }), 'order'))).toEqual(['1/0', '1/0']);
  });
  it('no pages or no layout: no plan', () => {
    expect(planPressSheets([], job({}))).toBeNull();
    expect(planPressSheets(book(4), job({ pagesPerSide: 0 }))).toBeNull();
  });

  // Every binding x machine x fill x length: nothing lost, nothing twice, and the
  // default agrees with the sheet count of the Imposition tab.
  it('places every page exactly once and matches the Imposition tab count', () => {
    const kinds: [BindingType, number][] = [['perfect', 2], ['perfect', 1], ['perfect-sawing', 2], ['hardcover', 2],
      ['saddle-stitch', 2], ['free-bind', 1], ['spiral', 1], ['cut-flat', 1]];
    for (const [binding, ppp] of kinds) for (const offset of [false, true]) for (const duplex of [true, false])
      for (const prods of [1, 2, 4, 8]) for (const n of [1, 2, 13, 32, 94, 100]) for (const runSize of [1, 500]) {
        const j = job({ binding, ppp, offset, duplex, runSize, pagesPerSide: prods * ppp,
          signatureSizes: binding === 'perfect-sawing' || binding === 'hardcover' ? Array(Math.ceil(n / 16)).fill(16) : undefined });
        const ctx = JSON.stringify({ ...j, n });
        for (const fill of fillsFor(j)) {
          const p = planPressSheets(book(n), j, fill)!;
          expect(p.sheets.flatMap(s => [...s.front, ...s.back]).sort((a, b) => a - b), ctx).toEqual(book(n).map(x => x.pageNumber));
          expect(p.groups.reduce((a, g) => a + g.run, 0), ctx).toBe(p.sheets.length * p.repeats);
        }
        if (j.signatureSizes) continue; // whole sets can hold more blanks than the page count alone
        const p = planPressSheets(book(n), j)!;
        const r = runSheets(prods, ppp, n, runSize, duplex ? 2 : 1, countsInRounds(binding, offset));
        expect(p.sheets.length * p.repeats, ctx).toBe(r.sheets);
        expect(p.fill).toBe(defaultFill(j, n));
      }
  });
});
