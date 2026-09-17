import { describe, it, expect } from 'vitest';
import {
  calcImposition,
  calcMixedImposition,
  calcSignatureSplit,
  calcSpineThickness,
  calcCoverDimensions,
  calcRealDimensions,
  applyDeviceMode,
  resolveDeviceMode,
  defaultFlapWidth,
  hardcoverSpineAllowance,
  blockSpineMultiplier,
  coverLabBlockThickness,
  pagesPerProduction,
  calcPerfectSinglesAlternative,
  getBestResults,
} from './calculations';
import { layoutSheet } from './sheetGeometry';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import type { PrintDevice, PaperSize, PdfInfo } from './types';

// --- Test fixtures -----------------------------------------------------------

const digital: PrintDevice = {
  id: 'dtest',
  name: 'Test Digital',
  shortSideMargin: 5,
  longSideMargin: 5,
  kind: 'digital',
};

const digitalWithModes: PrintDevice = {
  ...digital,
  id: 'dmodes',
  shortSideMargin: 5,
  longSideMargin: 5,
  modes: {
    simplex: { shortSideMargin: 3, longSideMargin: 3 },
    duplex: { shortSideMargin: 6, longSideMargin: 8 },
  },
  defaultMode: 'duplex',
};

// Canon-style: dynamic short-side margin capped so printable width ≤ 314 mm.
const canonLike: PrintDevice = {
  id: 'canon',
  name: 'Canon-like',
  shortSideMargin: 5,
  longSideMargin: 5,
  maxPrintableWidth: 314,
  minShortSideMargin: 5,
  kind: 'digital',
};

const kba: PrintDevice = {
  id: 'kba',
  name: 'KBA offset',
  kind: 'offset',
  shortSideMargin: 0,
  longSideMargin: 0,
  gripperMargin: 10,
  colorBarMargin: 8,
  productionGutter: 0,
  maxSheetWidth: 1050,
  maxSheetHeight: 750,
  minSheetWidth: 350,
  minSheetHeight: 500,
};

const sra3: PaperSize = { id: 'sra3', deviceId: digital.id, name: 'SRA3', width: 320, height: 450 };
const b2: PaperSize = { id: 'b2', deviceId: kba.id, name: 'B2', width: 500, height: 707 };
const b3: PaperSize = { id: 'b3', deviceId: kba.id, name: 'B3', width: 353, height: 500 };
const tooBig: PaperSize = { id: 'huge', deviceId: kba.id, name: 'Oversize', width: 2000, height: 2000 };
const canonSheet: PaperSize = { id: 'cs', deviceId: canonLike.id, name: 'SRA3', width: 320, height: 450 };

// --- calcImposition invariants ----------------------------------------------

describe('calcImposition invariants', () => {
  it('portrait A5 on SRA3 satisfies waste + cols/rows invariants', () => {
    const results = calcImposition(148, 210, digital, sra3, 3);
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(Number.isInteger(r.cols)).toBe(true);
      expect(Number.isInteger(r.rows)).toBe(true);
      expect(r.cols).toBeGreaterThanOrEqual(1);
      expect(r.rows).toBeGreaterThanOrEqual(1);
      expect(r.totalPagesPerSheet).toBe(r.cols * r.rows);
      expect(r.waste).toBeGreaterThanOrEqual(0);
      expect(r.waste).toBeLessThanOrEqual(100);
    }
  });

  it('does not throw on degenerate inputs and returns an array', () => {
    const cases: Array<[number, number]> = [
      [0, 100],
      [100, 0],
      [-5, 100],
      [Number.NaN, 100],
      [Number.POSITIVE_INFINITY, 10],
    ];
    for (const [w, h] of cases) {
      const r = calcImposition(w, h, digital, sra3, 3);
      expect(Array.isArray(r)).toBe(true);
    }
  });

  it('returns [] when cut marks exceed the printable area', () => {
    expect(calcImposition(100, 100, digital, sra3, 999)).toEqual([]);
  });
});

// --- Offset: power-of-two only, ≥ 2-up, size limits --------------------------

describe('offset (KBA) constraints', () => {
  it('only emits power-of-two cols and rows, and rejects 1-up layouts', () => {
    const results = calcImposition(148, 210, kba, b2, 3);
    expect(results.length).toBeGreaterThan(0);
    const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
    for (const r of results) {
      expect(isPow2(r.cols)).toBe(true);
      expect(isPow2(r.rows)).toBe(true);
      expect(r.totalPagesPerSheet).toBeGreaterThanOrEqual(2);
    }
  });

  it('B3 pow2 layouts still emit and satisfy invariants', () => {
    const results = calcImposition(148, 210, kba, b3, 3);
    for (const r of results) {
      const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
      expect(isPow2(r.cols)).toBe(true);
      expect(isPow2(r.rows)).toBe(true);
    }
  });

  it('rejects oversize sheets exceeding the press max', () => {
    expect(calcImposition(148, 210, kba, tooBig, 3)).toEqual([]);
  });
});

// --- Canon dynamic margin ----------------------------------------------------

describe('Canon dynamic short-side margin', () => {
  it('produces at least one layout when the sheet is wider than maxPrintableWidth', () => {
    const results = calcImposition(148, 210, canonLike, canonSheet, 3);
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.printableWidth).toBeLessThanOrEqual(canonLike.maxPrintableWidth!);
    }
  });
});

// --- Device mode helpers -----------------------------------------------------

describe('applyDeviceMode / resolveDeviceMode', () => {
  it('applyDeviceMode overlays the mode margins', () => {
    const s = applyDeviceMode(digitalWithModes, 'simplex');
    const d = applyDeviceMode(digitalWithModes, 'duplex');
    expect(s.shortSideMargin).toBe(3);
    expect(s.longSideMargin).toBe(3);
    expect(d.shortSideMargin).toBe(6);
    expect(d.longSideMargin).toBe(8);
  });

  it('applyDeviceMode returns the device unchanged when it has no modes', () => {
    expect(applyDeviceMode(digital, 'duplex')).toBe(digital);
  });

  it('applyDeviceMode leaves offset devices unchanged', () => {
    expect(applyDeviceMode(kba, 'duplex')).toBe(kba);
  });

  it('resolveDeviceMode falls back to defaultMode when the mode is missing', () => {
    const onlySimplex: PrintDevice = { ...digital, modes: { simplex: { shortSideMargin: 1, longSideMargin: 1 } } };
    expect(resolveDeviceMode(onlySimplex, 'simplex')).toBe('simplex');
    expect(resolveDeviceMode(onlySimplex, 'duplex')).toBe('duplex'); // default fallback
    expect(resolveDeviceMode(digitalWithModes, 'simplex')).toBe('simplex');
  });
});

// --- calcSignatureSplit accounting ------------------------------------------

describe('calcSignatureSplit accounting', () => {
  const pageCounts = [4, 8, 16, 20, 32, 33, 100, 101, 250, 500, 501, 1000];
  const thicknesses = [0.08, 0.1, 0.2, 0.35, 0.7];

  for (const pages of pageCounts) {
    for (const t of thicknesses) {
      it(`pages=${pages}, thickness=${t} conserves page count and yields %4 total`, () => {
        const split = calcSignatureSplit(pages, t);
        expect(split.totalPages % 4).toBe(0);
        expect(split.totalPages).toBeGreaterThanOrEqual(pages);
        const accounted = split.setsA * split.pagesA + split.setsB * split.pagesB;
        expect(accounted).toBe(split.totalPages);
        expect(split.setsA).toBeGreaterThanOrEqual(0);
        expect(split.setsB).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(split.setsA)).toBe(true);
        expect(Number.isInteger(split.setsB)).toBe(true);
      });
    }
  }
});

// --- Spine, cover width, flaps ----------------------------------------------

describe('calcSpineThickness / calcCoverDimensions', () => {
  it('spine = (pages/2) * paperThickness', () => {
    expect(calcSpineThickness(200, 0.1)).toBeCloseTo(10, 6);
    expect(calcSpineThickness(0, 0.1)).toBe(0);
  });

  it('perfect-bound cover width includes 2W + spine + spineExtra + 2*bleed', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 200 };
    const spine = calcSpineThickness(pdf.pages, 0.1); // 10
    const cov = calcCoverDimensions(pdf, 3, 'perfect', spine);
    // 2*148 + 10 + 1 (default spineExtra) + 2*3 = 313
    expect(cov.wr).toBeCloseTo(313, 6);
    expect(cov.hr).toBeCloseTo(216, 6);
  });

  it('flaps add exactly 2 * flapWidth to the cover width', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 200 };
    const spine = calcSpineThickness(pdf.pages, 0.1);
    const base = calcCoverDimensions(pdf, 3, 'perfect', spine).wr;
    const withFlaps = calcCoverDimensions(pdf, 3, 'perfect', spine, {
      perfect: { flapsEnabled: true, flapWidth: 70 },
    }).wr;
    expect(withFlaps - base).toBeCloseTo(140, 6);
  });

  it('defaultFlapWidth rounds 50% of block width to the nearest 5 mm', () => {
    expect(defaultFlapWidth(148)).toBe(75); // 74 → nearest 5 → 75
    expect(defaultFlapWidth(210)).toBe(105);
    expect(defaultFlapWidth(176)).toBe(90); // 88 → nearest 5 → 90
  });

  it('hardcover defaults to a flat spine (+4 allowance)', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 200 };
    const spine = calcSpineThickness(pdf.pages, 0.1); // 10
    const cov = calcCoverDimensions(pdf, 3, 'hardcover', spine);
    // 2*(148 - 4 + 10) + 1.15*10 + 4 + 2*20 = 308 + 11.5 + 44 = 363.5
    expect(cov.wr).toBeCloseTo(363.5, 6);
    // 210 + 6 + 2*20 = 256
    expect(cov.hr).toBeCloseTo(256, 6);
  });

  it('a round hardcover spine is exactly 1 mm wider than a flat one', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 200 };
    const spine = calcSpineThickness(pdf.pages, 0.1);
    const flat = calcCoverDimensions(pdf, 3, 'hardcover', spine, {
      hardcover: { spineType: 'flat' },
    });
    const round = calcCoverDimensions(pdf, 3, 'hardcover', spine, {
      hardcover: { spineType: 'round' },
    });
    expect(round.wr - flat.wr).toBeCloseTo(1, 6);
    // spine type must not touch the height
    expect(round.hr).toBeCloseTo(flat.hr, 6);
  });

  it('hardcoverSpineAllowance picks the allowance matching the spine type', () => {
    expect(hardcoverSpineAllowance()).toBe(4);
    expect(hardcoverSpineAllowance({ hardcover: { spineType: 'flat' } })).toBe(4);
    expect(hardcoverSpineAllowance({ hardcover: { spineType: 'round' } })).toBe(5);
    // both allowances stay independently editable
    expect(hardcoverSpineAllowance({ hardcover: { spineType: 'round', roundExtra: 8 } })).toBe(8);
    expect(hardcoverSpineAllowance({ hardcover: { footExtra: 2 } })).toBe(2);
  });

  it('hardcover spine multiplier stays 1.15 — the sewn block swells the spine', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 200 };
    const spine = calcSpineThickness(pdf.pages, 0.1); // 10
    const base = calcCoverDimensions(pdf, 3, 'hardcover', spine).wr;
    const unswollen = calcCoverDimensions(pdf, 3, 'hardcover', spine, {
      hardcover: { spineMultiplier: 1 },
    }).wr;
    // 1.15 x 10 vs 1.00 x 10
    expect(base - unswollen).toBeCloseTo(1.5, 6);
  });

  it('CoverLab gets the sewn block thickness, so both apps land on the same spine', () => {
    const Rt = calcSpineThickness(200, 0.1); // 10 raw
    // milled perfect: nothing to add
    expect(coverLabBlockThickness(Rt, 'perfect')).toBeCloseTo(10, 6);
    // sewn: folded sets swell the block
    expect(coverLabBlockThickness(Rt, 'perfect-sawing')).toBeCloseTo(11.5, 6);
    expect(coverLabBlockThickness(Rt, 'hardcover')).toBeCloseTo(11.5, 6);
    // CoverLab then adds its own allowance (perfect +1, hc flat +4) to what it is given.
    // Those totals must equal the spine Imposinator shows.
    expect(coverLabBlockThickness(Rt, 'perfect') + 1).toBeCloseTo(11, 6);
    expect(coverLabBlockThickness(Rt, 'hardcover') + hardcoverSpineAllowance()).toBeCloseTo(15.5, 6);
  });

  it('blockSpineMultiplier only swells sewn bindings', () => {
    expect(blockSpineMultiplier('perfect')).toBe(1);
    expect(blockSpineMultiplier('saddle-stitch')).toBe(1);
    expect(blockSpineMultiplier('spiral')).toBe(1);
    expect(blockSpineMultiplier('free-bind')).toBe(1);
    expect(blockSpineMultiplier('perfect-sawing')).toBeCloseTo(1.15, 6);
    expect(blockSpineMultiplier('hardcover')).toBeCloseTo(1.15, 6);
    // and it honours an override
    expect(blockSpineMultiplier('hardcover', { hardcover: { spineMultiplier: 1.3 } })).toBeCloseTo(1.3, 6);
  });

  it('calcRealDimensions is stable for perfect binding (paired since 2026-09-17)', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 100 };
    const r = calcRealDimensions(pdf, 3, 'perfect');
    // Was { 154, 216 } — one page — until perfect binding started imposing in
    // pairs: 2 x 148 trim + 4 mm spine gap + 3 mm bleed each outer edge.
    expect(r).toEqual({ wr: 306, hr: 216 });
  });
});

// --- calcMixedImposition ----------------------------------------------------

describe('calcMixedImposition', () => {
  it('returns null when the sheet is too small for even a single production', () => {
    const tiny: PaperSize = { id: 'tiny', deviceId: digital.id, name: 'Tiny', width: 40, height: 40 };
    expect(calcMixedImposition(100, 100, digital, tiny, 3)).toBeNull();
  });

  it('when a mixed layout wins, it beats the best single-orientation count', () => {
    // Pick a page/paper pair where mixed is known to help: 205×297 on 750×530.
    const paper: PaperSize = { id: 'p', deviceId: digital.id, name: 'Big', width: 750, height: 530 };
    const mixed = calcMixedImposition(211, 303, digital, paper, 3);
    const single = calcImposition(211, 303, digital, paper, 3);
    const bestSingle = single.length ? Math.max(...single.map(r => r.totalPagesPerSheet)) : 0;
    if (mixed) {
      expect(mixed.totalPagesPerSheet).toBeGreaterThan(bestSingle);
      expect(mixed.zoneA.cols * mixed.zoneA.rows).toBeGreaterThan(0);
      expect(mixed.zoneB.cols * mixed.zoneB.rows).toBeGreaterThan(0);
    }
  });
});
describe('perfect binding — pairs and the singles alternative', () => {
  const dev = defaultDevices.find(d => d.id === 'd1')!;
  const sheet = (w: number, h: number): PaperSize => ({ id: `s${w}x${h}`, deviceId: 'd1', name: `${w}x${h}`, width: w, height: h });

  it('imposes a pair: two pages, 4 mm spine to spine, bleed on the outer edges', () => {
    const pdf: PdfInfo = { width: 210, height: 297, pages: 84 };
    const r = calcRealDimensions(pdf, 3, 'perfect');
    // 2 x 210 trim + 4 spine gap + 3 bleed either side
    expect(r.wr).toBe(430);
    expect(r.hr).toBe(303);
    // the gap is fixed, not a function of the job's bleed
    expect(calcRealDimensions(pdf, 5, 'perfect').wr).toBe(2 * 210 + 4 + 10);
  });

  it('leaves the single-page bindings alone', () => {
    const pdf: PdfInfo = { width: 210, height: 297, pages: 84 };
    for (const b of ['free-bind', 'spiral'] as const) {
      expect(calcRealDimensions(pdf, 3, b)).toEqual({ wr: 216, hr: 303 });
    }
    expect(pagesPerProduction('perfect')).toBe(2);
    expect(pagesPerProduction('spiral')).toBe(1);
  });

  it('offers singles when a rigid pair wastes a strip of the sheet', () => {
    const pdf: PdfInfo = { width: 210, height: 297, pages: 84 };
    const paper = sheet(670, 920);
    const pair = calcRealDimensions(pdf, 3, 'perfect');
    const paired = getBestResults(calcImposition(pair.wr, pair.hr, dev, paper, 0))[0];
    const alt = calcPerfectSinglesAlternative(pdf, 3, paired, 0);
    expect(alt).not.toBeNull();
    // 2 pairs x 2 rows = 4 productions = 8 pages, against 3 x 3 = 9 single pages
    expect(alt!.pagesPaired).toBe(paired.totalPagesPerSheet * 2);
    expect(alt!.pagesSingles).toBeGreaterThan(alt!.pagesPaired);
    expect(alt!.result.paper.id).toBe(paper.id);
    expect(alt!.result.device.id).toBe(dev.id);
    expect(alt!).toMatchObject({ wr: 216, hr: 303 });
  });

  it('stays quiet when pairing already uses the sheet as well or better', () => {
    const pdf: PdfInfo = { width: 210, height: 297, pages: 84 };
    // 2 pairs across exactly: singles can only match it, never beat it.
    const paper = sheet(880, 920);
    const pair = calcRealDimensions(pdf, 3, 'perfect');
    const paired = getBestResults(calcImposition(pair.wr, pair.hr, dev, paper, 0))[0];
    expect(calcPerfectSinglesAlternative(pdf, 3, paired, 0)).toBeNull();
  });

  it('never claims a win it cannot draw: the alternative fits the same sheet', () => {
    const pdf: PdfInfo = { width: 148, height: 210, pages: 64 };
    for (const p of defaultPaperSizes.filter(x => x.deviceId === 'd1')) {
      const pair = calcRealDimensions(pdf, 3, 'perfect');
      const paired = getBestResults(calcImposition(pair.wr, pair.hr, dev, p, 3))[0] ?? null;
      const alt = calcPerfectSinglesAlternative(pdf, 3, paired, 3);
      if (!alt) continue;
      const L = layoutSheet(alt.result, alt.wr, alt.hr, 3);
      expect(L.overflow).toBe(false);
      expect(alt.pagesSingles).toBe(alt.result.totalPagesPerSheet);
    }
  });
});

describe('the 170x240 on 750x530 case (dk, 2026-09-17)', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!; // HP Indigo, images 11 mm in
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 };
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const pairedAt = (relief?: { short: number; long: number }) => {
    const d = calcRealDimensions(pdf, 3, 'perfect');
    return getBestResults(calcImposition(d.wr, d.hr, dev, paper, 0, relief))[0];
  };

  it('nine-up does not fit the printable area, which is why it is not offered', () => {
    // 3 x 176 = 528 mm of production against 530 - 2x11 = 508 mm the press images
    const alt = calcPerfectSinglesAlternative(pdf, 3, pairedAt(), 0);
    expect(alt).toBeNull();
    const singles = calcImposition(176, 246, dev, paper, 0);
    expect(Math.max(...singles.map(r => r.cols))).toBeLessThan(3);
  });

  it('give the machine margin back and it is 3x3 — the alternative must see that relief', () => {
    const relief = { short: 11, long: 3 };
    const paired = pairedAt(relief);
    expect(paired.totalPagesPerSheet * 2).toBe(8); // pairs gain nothing from it

    const alt = calcPerfectSinglesAlternative(pdf, 3, paired, 0, relief);
    expect(alt).not.toBeNull();
    expect(alt!.result.cols).toBe(3);
    expect(alt!.result.rows).toBe(3);
    expect(alt!.pagesSingles).toBe(9);
    expect(alt!.pagesPaired).toBe(8);

    // and without passing the relief through it silently loses — the bug.
    expect(calcPerfectSinglesAlternative(pdf, 3, paired, 0)).toBeNull();
  });

  it('cut marks cost the third column at 3 mm bleed, but not at 2 mm', () => {
    const relief = { short: 11, long: 3 };
    const colsAt = (bleed: number, cutMarks: number) =>
      Math.max(...calcImposition(170 + 2 * bleed, 240 + 2 * bleed, dev, paper, cutMarks, relief).map(r => r.cols));
    expect(colsAt(3, 0)).toBe(3);
    expect(colsAt(3, 3)).toBe(2); // 528 + 6 > 530
    expect(colsAt(2, 3)).toBe(3); // 522 + 6 fits
  });
});
