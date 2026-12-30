import { describe, it, expect } from 'vitest';
import {
  expandSplit, parseSizes, sizesValid, spreadProblem, summarizeSizes,
  setThickness, resolveSpread, solveIntegerSplit, planSignatures, partnerSet, setPicks,
} from './signatureSpread';
import { calcSignatureSplit } from './calculations';
import { composeSheets } from './inkAnalysis';
import { PageColorResult, SignatureSplit } from './types';

const split = (o: Partial<SignatureSplit> = {}): SignatureSplit => ({
  setsA: 4, pagesA: 16, setsB: 1, pagesB: 20,
  thicknessA: 0, thicknessB: 0, totalPages: 84, warning: null, ...o,
});

describe('the spread', () => {
  it('expands a split into book order, small sets first', () => {
    expect(expandSplit(split())).toEqual([16, 16, 16, 16, 20]);
  });

  it('summarises runs in the order given', () => {
    expect(summarizeSizes([16, 16, 16, 16, 20])).toBe('4 × 16 + 1 × 20');
    // A reordered spread is NOT collapsed back into one run — the order is the point.
    expect(summarizeSizes([20, 16, 16, 16, 16])).toBe('1 × 20 + 4 × 16');
  });

  it('parses whatever the user types', () => {
    expect(parseSizes('16, 16,20')).toEqual([16, 16, 20]);
    expect(parseSizes('16 16 20')).toEqual([16, 16, 20]);
    expect(parseSizes('')).toEqual([]);
  });
});

describe('the two rules', () => {
  it('rejects a set that is not a multiple of 4', () => {
    expect(sizesValid([16, 18], 34)).toBe(false);
    expect(spreadProblem([16, 18], 34)).toBe('not-multiple-of-4');
  });

  it('rejects a spread that leaves pages out', () => {
    expect(sizesValid([16, 16], 84)).toBe(false);
    expect(spreadProblem([16, 16], 84)).toBe('too-few-pages');
  });

  it('accepts a spread that covers the book, counting the surplus as blanks', () => {
    expect(sizesValid([16, 16, 16, 16, 20], 84)).toBe(true);
    expect(resolveSpread(split(), '16,16,20,20,16', 84).blanks).toBe(4);
  });
});

describe('resolveSpread', () => {
  it('follows the auto plan when nothing is typed', () => {
    const r = resolveSpread(split(), '', 84);
    expect(r.sizes).toEqual([16, 16, 16, 16, 20]);
    expect(r.edited).toBe(false);
    expect(r.problem).toBeNull();
  });

  it('honours a reorder — same sets, different order', () => {
    const r = resolveSpread(split(), '20, 16, 16, 16, 16', 84);
    expect(r.sizes).toEqual([20, 16, 16, 16, 16]);
    expect(r.edited).toBe(true);
  });

  it('falls back to the plan on a bad spread AND says why', () => {
    const r = resolveSpread(split(), '16, 16', 84);
    expect(r.sizes).toEqual([16, 16, 16, 16, 20]);   // the plan, not the typed list
    expect(r.edited).toBe(false);
    expect(r.problem).toBe('too-few-pages');
  });
});

describe('planSignatures', () => {
  it('reports the A/B pair as impossible instead of silently inventing one', () => {
    // 84 pages cannot be split into sets of 32 and 32.
    const plan = planSignatures({
      pages: 84, paperThickness: 0.1, overridePagesA: 32, overridePagesB: 32,
      recommend: calcSignatureSplit,
    });
    expect(plan.impossible).toBe(true);
    expect(plan.split).toBe(plan.recommended);   // the plan stands in
  });

  it('uses an A/B pair that does divide the book', () => {
    const plan = planSignatures({
      pages: 84, paperThickness: 0.1, overridePagesA: 12, overridePagesB: 12,
      recommend: calcSignatureSplit,
    });
    expect(plan.impossible).toBe(false);
    expect(plan.spread.sizes).toEqual(Array(7).fill(12));
  });

  it('lets the typed spread beat the A/B pair', () => {
    const plan = planSignatures({
      pages: 84, paperThickness: 0.1, sizesOverride: '20, 20, 24, 20',
      recommend: calcSignatureSplit,
    });
    expect(plan.spread.sizes).toEqual([20, 20, 24, 20]);
    expect(plan.spread.edited).toBe(true);
  });
});

describe('two sets differ by at most 4 pages', () => {
  const plan = (pages: number, o: { a?: number; b?: number; sizes?: string }) => planSignatures({
    pages, paperThickness: 0.1, overridePagesA: o.a ?? null, overridePagesB: o.b ?? null, sizesOverride: o.sizes, recommend: calcSignatureSplit,
  });

  it('moves the second set when the first one changes: 20 to 16 gives 16 + 20', () => {
    const before = plan(84, { a: 20 }), after = plan(84, { a: 16 });
    expect([before.pagesA, before.pagesB]).toEqual([20, 24]);
    expect([after.pagesA, after.pagesB]).toEqual([16, 20]);
    expect(after.spread.sizes).toEqual([16, 16, 16, 16, 20]);
  });

  it('moves the first set when the second one changes', () => {
    const p = plan(84, { b: 24 });
    expect([p.pagesA, p.pagesB]).toEqual([20, 24]);
    // 12 + 16 would come out as 7 x 12 and drop the chosen 16, so the partner is 20.
    expect(plan(84, { b: 16 }).pagesA).toBe(20);
  });

  it('refuses a pair or a typed list that is further apart', () => {
    expect(plan(84, { a: 12, b: 24 }).impossible).toBe(true);
    const typed = plan(84, { sizes: '24, 24, 24, 12' });
    expect(typed.spread.problem).toBe('too-different');
    expect(typed.spread.sizes).toEqual([16, 16, 16, 16, 20]);
  });

  it('holds for every book, whichever set is changed', () => {
    for (let pages = 8; pages <= 640; pages += 4) for (let v = 4; v <= 48; v += 4) for (const which of ['A', 'B'] as const) {
      const other = partnerSet(pages, v, which, 0.1);
      expect(Math.abs(other - v)).toBeLessThanOrEqual(4);
      expect(other).toBeGreaterThanOrEqual(4);
      const p = plan(pages, which === 'A' ? { a: v } : { b: v });
      if (!p.impossible) {
        expect(p.spread.sizes.reduce((x, y) => x + y, 0)).toBe(pages);
        expect(p.spread.sizes).toContain(v);
      }
      for (const pick of setPicks(pages, 0.1)) expect(Math.max(...pick) - Math.min(...pick)).toBeLessThanOrEqual(4);
    }
  });
});

describe('setThickness', () => {
  it('counts half the pages as sheets', () => {
    expect(setThickness(16, 0.1)).toBeCloseTo(0.8);
  });
});

describe('solveIntegerSplit', () => {
  it('prefers a whole number of small sets', () => {
    expect(solveIntegerSplit(96, 16, 20)).toEqual({ setsA: 6, setsB: 0 });
  });
  it('mixes in large sets when it must', () => {
    expect(solveIntegerSplit(84, 16, 20)).toEqual({ setsA: 4, setsB: 1 });
  });
  it('gives up rather than guessing', () => {
    expect(solveIntegerSplit(84, 32, 32)).toBeNull();
  });
});

describe('the order reaches the sheets', () => {
  const pages: PageColorResult[] = Array.from({ length: 84 }, (_, i) => ({
    pageNumber: i + 1,
    // Only page 84 is colour: it sits in the LAST signature whichever order is
    // used, but in a different physical sheet position.
    isColor: i + 1 === 84,
  } as PageColorResult));

  it('puts the 20-set first when the user asks for it', () => {
    const a = composeSheets(pages, 'perfect-sawing', [16, 16, 16, 16, 20]);
    const b = composeSheets(pages, 'perfect-sawing', [20, 16, 16, 16, 16]);
    // Same sheet count, different page-to-sheet mapping.
    expect(a.length).toBe(21);
    expect(b.length).toBe(21);
    expect(a[0].pages).not.toEqual(b[0].pages);
    // First signature spans its own pages in each case.
    expect(Math.max(...a.slice(0, 4).flatMap(s => s.pages))).toBe(16);
    expect(Math.max(...b.slice(0, 5).flatMap(s => s.pages))).toBe(20);
  });

  it('covers every page exactly once, in any order', () => {
    for (const order of [[16, 16, 16, 16, 20], [20, 16, 16, 16, 16], [12, 12, 12, 12, 12, 12, 12]]) {
      const sheets = composeSheets(pages, 'perfect-sawing', order);
      const all = sheets.flatMap(s => s.pages).sort((x, y) => x - y);
      expect(all).toEqual(Array.from({ length: 84 }, (_, i) => i + 1));
    }
  });
});
