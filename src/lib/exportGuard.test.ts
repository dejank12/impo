import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { checkColorSplit, verifySplitOutput, checkImpositionReport, expandRanges, fillVars, hasErrors, type CalcSnapshot } from './exportGuard';
import { pitstopRanges, pagesOfSheets } from './pageLists';
import type { ImpositionResult, SheetColorResult } from './types';

const sheets = (pairs: [number[], boolean][]): SheetColorResult[] =>
  pairs.map(([pages, isColor], i) => ({ sheetNumber: i + 1, pages, isColor }));

describe('expandRanges', () => {
  it('inverts pitstopRanges and the spaced on-screen form', () => {
    const nums = [1, 2, 3, 7, 9, 10];
    expect(expandRanges(pitstopRanges(nums))).toEqual(nums);
    expect(expandRanges('1-3, 7, 9-10')).toEqual(nums);
    expect(expandRanges('—')).toEqual([]);
    expect(expandRanges('1-3;7')).toEqual([NaN]);
  });
});

describe('checkColorSplit', () => {
  const sh = sheets([[[1, 2], true], [[3, 4], false], [[5, 6], false]]);
  const base = {
    documentPages: 6, analysedPages: [1, 2, 3, 4, 5, 6], sheets: sh, binding: 'perfect' as const,
    colorPages: pagesOfSheets(sh, true, 6), bwPages: pagesOfSheets(sh, false, 6),
  };

  it('passes a consistent split', () => {
    expect(checkColorSplit({ ...base, colorPagesText: '1-2', bwPagesText: '3-6' })).toEqual([]);
  });

  it('catches a page missing from both splits', () => {
    const r = checkColorSplit({ ...base, bwPages: [3, 4, 5] });
    expect(r.map(i => i.key)).toContain('guardPagesMissing');
    expect(hasErrors(r)).toBe(true);
  });

  it('catches a page in both, and a page past the end', () => {
    const r = checkColorSplit({ ...base, colorPages: [1, 2, 3, 7] });
    expect(r.map(i => i.key)).toEqual(expect.arrayContaining(['guardPagesInBoth', 'guardPagesPastEnd']));
  });

  it('catches an analysis that does not cover the document', () => {
    const r = checkColorSplit({ ...base, documentPages: 8 });
    expect(r.map(i => i.key)).toContain('guardAnalysisCount');
  });

  it('catches report text that says something else', () => {
    const r = checkColorSplit({ ...base, colorPagesText: '1-3', bwPagesText: '3-6' });
    expect(r.find(i => i.key === 'guardRangeText')?.vars?.which).toBe('COLOR');
  });

  it('saddle-stitch padding is not an error once clamped', () => {
    const s = sheets([[[6, 1, 2, 5], false], [[4, 3], true]]); // 5 pages padded to 6
    const r = checkColorSplit({
      documentPages: 5, analysedPages: [1, 2, 3, 4, 5], sheets: s, binding: 'saddle-stitch',
      colorPages: pagesOfSheets(s, true, 5), bwPages: pagesOfSheets(s, false, 5),
    });
    expect(r).toEqual([]);
  });
});

describe('verifySplitOutput', () => {
  const makeSrc = async () => {
    const d = await PDFDocument.create();
    d.addPage([500, 700]); d.addPage([500, 700]); d.addPage([300, 300]);
    return (await d.save()).slice().buffer as ArrayBuffer;
  };

  it('accepts a faithful copy', async () => {
    const src = await makeSrc();
    const s = await PDFDocument.load(src.slice(0));
    const out = await PDFDocument.create();
    (await out.copyPages(s, [0, 2])).forEach(p => out.addPage(p));
    expect(await verifySplitOutput(await out.save(), src, [1, 3])).toEqual([]);
  });

  it('flags a wrong page count and a wrong page', async () => {
    const src = await makeSrc();
    const s = await PDFDocument.load(src.slice(0));
    const out = await PDFDocument.create();
    (await out.copyPages(s, [0])).forEach(p => out.addPage(p));
    expect((await verifySplitOutput(await out.save(), src, [1, 3]))[0].key).toBe('guardOutputCount');
    // page 1 was copied where page 3 (a different size) was asked for
    const out2 = await PDFDocument.create();
    (await out2.copyPages(s, [0, 0])).forEach(p => out2.addPage(p));
    expect((await verifySplitOutput(await out2.save(), src, [1, 3]))[0].key).toBe('guardOutputPageSize');
  });
});

describe('checkImpositionReport', () => {
  const snap: CalcSnapshot = { bleed: 3, cutMarks: 3, paperId: '1', binding: 'perfect', pdfWidth: 148, pdfHeight: 210, pdfPages: 120, deviceIds: ['d1'] };
  const res = (over: Partial<ImpositionResult> = {}): ImpositionResult => ({
    device: { id: 'd1' } as ImpositionResult['device'], paper: { id: 's', width: 330, height: 488 } as ImpositionResult['paper'],
    cols: 2, rows: 2, orientation: 'portrait', waste: 20, totalPagesPerSheet: 4,
    usedWidth: 2 * 154, usedHeight: 2 * 216, printableWidth: 310, printableHeight: 460, ...over,
  });
  const base = { calculatedWith: snap, current: snap, bestBlock: res(), bestCover: null, wrBlock: 154, hrBlock: 216 };

  it('passes consistent results', () => {
    expect(checkImpositionReport({ ...base, spineThickness: 6, paperThickness: 0.1 })).toEqual([]);
  });

  it('flags results from an older Calculate, naming what changed', () => {
    const r = checkImpositionReport({ ...base, current: { ...snap, bleed: 5, paperId: '2' } });
    expect(r[0].key).toBe('guardStaleResults');
    expect(r[0].vars?.fields).toBe('bleed, paper');
  });

  it('flags a layout that does not match the printed production size', () => {
    // bleed went 3 → 5 but the result was not recomputed: 158 wide now
    const r = checkImpositionReport({ ...base, wrBlock: 158 });
    expect(r.map(i => i.key)).toContain('guardGeometry');
  });

  it('landscape swaps the edges', () => {
    const r = checkImpositionReport({ ...base, bestBlock: res({ orientation: 'landscape', usedWidth: 2 * 216, usedHeight: 2 * 154 }) });
    expect(r).toEqual([]);
  });

  it('checks spine and signatures', () => {
    const r = checkImpositionReport({ ...base, spineThickness: 5, paperThickness: 0.1, signatureSizes: [16, 16, 18, 64] });
    expect(r.map(i => i.key)).toEqual(expect.arrayContaining(['guardSpine', 'guardSigNotX4']));
    const short = checkImpositionReport({ ...base, signatureSizes: [16, 16] });
    expect(short.map(i => i.key)).toContain('guardSigShort');
  });
});

describe('fillVars', () => {
  it('fills every occurrence', () => {
    expect(fillVars('{n} of {n} ({x})', { n: 3, x: 'a' })).toBe('3 of 3 (a)');
  });
});
