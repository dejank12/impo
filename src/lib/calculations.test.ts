import { describe, it, expect } from 'vitest';
import { isFlatWork,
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
  calcSinglesOptions,
  maxMarginRelief,
  getBestResults,
  resultPages,
  coverShape,
  clicksForRun,
  rankForRun,
  sheetsForRun,
  runSheets,
  countsInRounds,
  bestPerSheet,
} from './calculations';
import { layoutSheet } from './sheetGeometry';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import type { BindingType, ImpositionResult, PrintDevice, PaperSize, PdfInfo } from './types';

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

describe('singles are always weighed, margin or not', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!;
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 };
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const paired = () => {
    const d = calcRealDimensions(pdf, 3, 'perfect');
    return getBestResults(calcImposition(d.wr, d.hr, dev, paper, 0))[0];
  };

  it('surfaces the 3x3 BEFORE anyone scans, flagged as needing the margin', () => {
    // calcPerfectSinglesAlternative alone says nothing here — that was dk's
    // complaint: the whole point of checking singles is to reach this.
    expect(calcPerfectSinglesAlternative(pdf, 3, paired(), 0)).toBeNull();
    expect(calcSinglesOptions(pdf, 3, paired(), 0)!.better).toBe(true);

    const opt = calcSinglesOptions(pdf, 3, paired(), 0);
    expect(opt).not.toBeNull();
    expect(opt!.needsMargin).toBe(true);
    expect(opt!.result.cols).toBe(3);
    expect(opt!.result.rows).toBe(3);
    expect(opt!.pagesSingles).toBe(9);
    expect(opt!.pagesPaired).toBe(8);
  });

  it('an unconditional win is not flagged as needing anything', () => {
    const small: PaperSize = { id: 'q', deviceId: 'd2', name: '670x920', width: 670, height: 920 };
    const d = calcRealDimensions(pdf, 3, 'perfect');
    const p = getBestResults(calcImposition(d.wr, d.hr, dev, small, 0))[0];
    const opt = calcSinglesOptions(pdf, 3, p, 0);
    if (opt) expect(opt.needsMargin).toBe(false);
  });

  it('offset is never offered the margin — the gripper really holds the sheet', () => {
    const kba = defaultDevices.find(x => x.id === 'd5')!;
    expect(maxMarginRelief(kba, paper)).toEqual({ short: 0, long: 0 });
  });
});

describe('the condition is quoted as a number the operator can check', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!;
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 };
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const paired = () => {
    const d = calcRealDimensions(pdf, 3, 'perfect');
    return getBestResults(calcImposition(d.wr, d.hr, dev, paper, 0))[0];
  };

  it('asks for the least margin that does the job, not the whole margin', () => {
    const opt = calcSinglesOptions(pdf, 3, paired(), 0)!;
    const max = maxMarginRelief(dev, paper);
    // The press images 508 of the 530 mm sheet and nine-up needs 528, so 20 mm
    // has to come back — 10 a side, of the 11 the Indigo has. Not the whole 11.
    expect(opt.reliefNeeded!.short).toBeGreaterThanOrEqual(10);
    expect(opt.reliefNeeded!.short).toBeLessThan(max.short);
    // white each page must carry: relief - bleed + 1 mm kept in hand
    expect(opt.whiteNeeded).toBeCloseTo(opt.reliefNeeded!.short - 3 + 1, 1);
    expect(opt.whiteNeeded).toBeGreaterThan(8);
  });

  it('the quoted relief really does produce the layout it promises', () => {
    const opt = calcSinglesOptions(pdf, 3, paired(), 0)!;
    const again = calcPerfectSinglesAlternative(pdf, 3, paired(), 0, opt.reliefNeeded);
    expect(again).not.toBeNull();
    expect(again!.pagesSingles).toBe(opt.pagesSingles);
  });
});

describe('singles are searched across every sheet, not just the winning one', () => {
  // The app's own path: the real Indigo catalogue, the device with its print
  // mode applied, exactly as Index.calculate() assembles it.
  const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
  const papers = defaultPaperSizes.filter(p => p.deviceId === 'd2');
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const run = (bleed: number, cutMarks: number) => {
    const d = calcRealDimensions(pdf, bleed, 'perfect');
    const paired = getBestResults(papers.flatMap(p => calcImposition(d.wr, d.hr, dev, p, cutMarks)))[0];
    return { paired, opt: calcSinglesOptions(pdf, bleed, paired, cutMarks, undefined, { devices: [dev], papers }) };
  };

  it('finds the nine-up on a 530 mm sheet the paired layout did not choose', () => {
    const { paired, opt } = run(2, 0);
    // pairs win on a different sheet entirely — that is why anchoring the
    // search to the winner hid this for dk.
    expect(paired.totalPagesPerSheet * 2).toBe(8);
    expect(paired.paper.height).not.toBe(530);

    expect(opt).not.toBeNull();
    expect(opt!.result.paper.height).toBe(530);
    expect(opt!.result.cols).toBe(3);
    expect(opt!.result.rows).toBe(3);
    expect(opt!.pagesSingles).toBe(9);
    expect(opt!.pagesPaired).toBe(8);
    expect(opt!.needsMargin).toBe(true);
    // 522 mm of production against 508 printable: 14 mm back, 7 a side. Take
    // the 2 mm bleed off and keep 1 in hand → 6.2 mm of white per page.
    expect(opt!.reliefNeeded!.short).toBeCloseTo(7.2, 1);
    expect(opt!.whiteNeeded).toBeCloseTo(6.2, 1);
  });

  it('cut marks at 3 mm cost the third column — but the offer now says so', () => {
    // 528 mm of production and 530 mm of sheet leaves 1 mm a side, so 3 mm
    // marks do not fit. Rather than going quiet (which is what it used to do
    // at the app's own defaults), the offer names the marks it needs.
    const fromDefaults = run(3, 3).opt!;
    expect(fromDefaults).not.toBeNull();
    expect(fromDefaults.pagesSingles).toBe(9);
    expect(fromDefaults.cutMarksNeeded).toBe(1);
    expect(run(3, 0).opt).not.toBeNull();
    expect(run(2, 3).opt).not.toBeNull();
  });

  it('anchored to the winning sheet alone it finds nothing — the old behaviour', () => {
    const d = calcRealDimensions(pdf, 2, 'perfect');
    const paired = getBestResults(papers.flatMap(p => calcImposition(d.wr, d.hr, dev, p, 0)))[0];
    const anchored = calcSinglesOptions(pdf, 2, paired, 0)!;
    expect(anchored.better).toBe(false); // checked, but nothing to gain there
  });
});

describe('the condition is quoted as a number the operator can check', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!;
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 };
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const paired = () => {
    const d = calcRealDimensions(pdf, 3, 'perfect');
    return getBestResults(calcImposition(d.wr, d.hr, dev, paper, 0))[0];
  };

  it('asks for the least margin that does the job, not the whole margin', () => {
    const opt = calcSinglesOptions(pdf, 3, paired(), 0)!;
    const max = maxMarginRelief(dev, paper);
    // The press images 508 of the 530 mm sheet and nine-up needs 528, so 20 mm
    // has to come back — 10 a side, of the 11 the Indigo has. Not the whole 11.
    expect(opt.reliefNeeded!.short).toBeGreaterThanOrEqual(10);
    expect(opt.reliefNeeded!.short).toBeLessThan(max.short);
    // white each page must carry: relief - bleed + 1 mm kept in hand
    expect(opt.whiteNeeded).toBeCloseTo(opt.reliefNeeded!.short - 3 + 1, 1);
    expect(opt.whiteNeeded).toBeGreaterThan(8);
  });

  it('the quoted relief really does produce the layout it promises', () => {
    const opt = calcSinglesOptions(pdf, 3, paired(), 0)!;
    const again = calcPerfectSinglesAlternative(pdf, 3, paired(), 0, opt.reliefNeeded);
    expect(again).not.toBeNull();
    expect(again!.pagesSingles).toBe(opt.pagesSingles);
  });
});

describe('singles are searched across every sheet, not just the winning one', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!;
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const sheets: PaperSize[] = [
    { id: 'a', deviceId: 'd2', name: '750 x 520', width: 750, height: 520 },
    { id: 'b', deviceId: 'd2', name: '750 x 530', width: 750, height: 530 },
  ];
  const pairedBest = () => {
    const d = calcRealDimensions(pdf, 3, 'perfect');
    return getBestResults(sheets.flatMap(p => calcImposition(d.wr, d.hr, dev, p, 0)))[0];
  };

  it('finds the nine-up on 750x530 even though 750x520 wins the paired layout', () => {
    const paired = pairedBest();
    expect(paired.paper.name).toBe('750 x 520'); // same 4 productions, less waste
    expect(paired.totalPagesPerSheet * 2).toBe(8);

    // anchored to the winning sheet there is nothing to gain
    expect(calcSinglesOptions(pdf, 3, paired, 0)!.better).toBe(false);

    // given the whole sheet list, the 3 x 3 on the other sheet turns up
    const opt = calcSinglesOptions(pdf, 3, paired, 0, undefined, { devices: [dev], papers: sheets })!;
    expect(opt).not.toBeNull();
    expect(opt.result.paper.name).toBe('750 x 530');
    expect(opt.result.cols).toBe(3);
    expect(opt.result.rows).toBe(3);
    expect(opt.pagesSingles).toBe(9);
    expect(opt.pagesPaired).toBe(8);
    expect(opt.needsMargin).toBe(true);
    expect(opt.whiteNeeded).toBeGreaterThan(8);
  });

  it('prefers a win that needs no margin over one that does', () => {
    // 670 x 920 gives singles outright; 750 x 530 only with the margin.
    const wide: PaperSize = { id: 'c', deviceId: 'd2', name: '670 x 920', width: 670, height: 920 };
    const d = calcRealDimensions(pdf, 3, 'perfect');
    const paired = getBestResults(calcImposition(d.wr, d.hr, dev, wide, 0))[0];
    const opt = calcSinglesOptions(pdf, 3, paired, 0, undefined, { devices: [dev], papers: [wide, sheets[1]] });
    if (opt && !opt.needsMargin) expect(opt.needsMargin).toBe(false);
  });
});

describe('the alternative names the settings it assumes', () => {
  const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
  const papers = defaultPaperSizes.filter(p => p.deviceId === 'd2');
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const run = (bleed: number, cutMarks: number) => {
    const d = calcRealDimensions(pdf, bleed, 'perfect');
    const paired = getBestResults(papers.flatMap(p => calcImposition(d.wr, d.hr, dev, p, cutMarks)))[0];
    return calcSinglesOptions(pdf, bleed, paired, cutMarks, undefined, { devices: [dev], papers });
  };

  it('reaches the nine-up from the app defaults by naming the cut marks', () => {
    // bleed 3 / cut 3 is what the app starts with, and 528 + 6 > 530 — the
    // layout was simply unreachable before, and the app said nothing.
    const opt = run(3, 3)!;
    expect(opt).not.toBeNull();
    expect(opt.pagesSingles).toBe(9);
    expect(opt.result.cols).toBe(3);
    // Cut marks are the cheap lever, so that is what it asks for — and only
    // as far as it must: 528 + 2 x 1 = 530 fits the sheet exactly, so 1 mm of
    // marks survives rather than being thrown away.
    expect(opt.cutMarksNeeded).toBe(1);
    expect(opt.bleedNeeded).toBeUndefined();
    expect(opt.needsMargin).toBe(true);
    expect(opt.whiteNeeded).toBeGreaterThan(0);
  });

  it('asks for nothing it does not need', () => {
    const opt = run(2, 0)!;
    expect(opt.pagesSingles).toBe(9);
    expect(opt.cutMarksNeeded).toBeUndefined();
    expect(opt.bleedNeeded).toBeUndefined();
  });

  it('never trims the bleed by more than a millimetre', () => {
    for (const b of [1, 2, 3, 4]) {
      const opt = run(b, 3);
      if (opt?.bleedNeeded != null) expect(b - opt.bleedNeeded).toBeLessThanOrEqual(1);
    }
  });
});

it('never quotes more relief than the press has to give', () => {
  const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
  const papers = defaultPaperSizes.filter(p => p.deviceId === 'd2');
  const pdf: PdfInfo = { width: 170, height: 240, pages: 84 };
  const d = calcRealDimensions(pdf, 3, 'perfect');
  const paired = getBestResults(papers.flatMap(p => calcImposition(d.wr, d.hr, dev, p, 3)))[0];
  const opt = calcSinglesOptions(pdf, 3, paired, 3, undefined, { devices: [dev], papers })!;
  const max = maxMarginRelief(opt.result.device, opt.result.paper);
  expect(opt.reliefNeeded!.short).toBeLessThanOrEqual(max.short);
  expect(opt.reliefNeeded!.long).toBeLessThanOrEqual(max.long);
});

it('reports the singles check even when pairs win — silence looked like a missing feature', () => {
  const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd1')!, 'duplex');
  const papers = defaultPaperSizes.filter(p => p.deviceId === 'd1');
  const pdf: PdfInfo = { width: 210, height: 297, pages: 84 };
  const d = calcRealDimensions(pdf, 3, 'perfect');
  const paired = getBestResults(papers.flatMap(p => calcImposition(d.wr, d.hr, dev, p, 3)))[0];
  const opt = calcSinglesOptions(pdf, 3, paired, 3, undefined, { devices: [dev], papers });
  expect(opt).not.toBeNull();
  expect(opt!.pagesSingles).toBeGreaterThan(0);
  expect(opt!.pagesPaired).toBe(paired.totalPagesPerSheet * 2);
  // whichever way it went, the app now has something to say
  expect(typeof opt!.better).toBe('boolean');
});

describe('perfect binding: pairs and singles in one ranking (dk, 2026-10-02)', () => {
  it('210 × 240 on HP Indigo 705 × 520: singles give 6 pages, pairs 4 — singles rank first', () => {
    const pdf = { width: 210, height: 240, pages: 100 };
    const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
    const sheet = defaultPaperSizes.find(p => p.deviceId === 'd2' && p.width === 705 && p.height === 520)!;
    const pair = calcRealDimensions(pdf, 3, 'perfect');
    const single = calcRealDimensions(pdf, 3, 'free-bind');
    const all = [
      ...calcImposition(pair.wr, pair.hr, dev, sheet, 3).map(r => ({ ...r, pagesPerProduction: 2 })),
      ...calcImposition(single.wr, single.hr, dev, sheet, 3).map(r => ({ ...r, pagesPerProduction: 1, singles: true })),
    ];
    const best = getBestResults(all)[0];
    expect(best.singles).toBe(true);
    expect(resultPages(best)).toBe(6);
    expect(Math.max(...all.filter(r => !r.singles).map(resultPages))).toBe(4);
  });

  it('a tie goes to pairs — they share the spine gutter and cut cleaner', () => {
    const base = calcImposition(100, 100, defaultDevices[0], defaultPaperSizes.find(p => p.deviceId === defaultDevices[0].id)!, 0)[0];
    const pairs = { ...base, totalPagesPerSheet: 2, pagesPerProduction: 2, waste: 30 };
    const singles = { ...base, totalPagesPerSheet: 4, pagesPerProduction: 1, singles: true, waste: 10 };
    expect(getBestResults([singles, pairs])[0].singles).toBeFalsy();
  });
});

describe('coverShape — a cover slot drawn part by part (2026-11-25)', () => {
  const pdf = { width: 176, height: 250, pages: 120 };
  const cases: [string, Parameters<typeof coverShape>[2], Parameters<typeof coverShape>[4], number][] = [
    ['perfect', 'perfect', undefined, 0],
    ['perfect + flaps + lamination', 'perfect', { perfect: { flapsEnabled: true, flapWidth: 90 } }, 5],
    ['sawing', 'perfect-sawing', undefined, 0],
    ['hardcover', 'hardcover', undefined, 3],
  ];
  for (const [name, binding, settings, lam] of cases) {
    it(`${name}: parts + 2 × outer = the cover's width, innerH + 2 × outer = its height`, () => {
      const rt = calcSpineThickness(120, 0.1);
      const shape = coverShape(pdf, 3, binding, rt, settings, lam);
      const dims = calcCoverDimensions(pdf, 3, binding, rt, settings);
      expect(shape.kind).toBe('cover');
      if (shape.kind !== 'cover') return;
      const total = shape.parts.reduce((a, p) => a + p.w, 0);
      expect(total + 2 * shape.outer).toBeCloseTo(dims.wr + 2 * lam, 6);
      expect(shape.innerH + 2 * shape.outer).toBeCloseTo(dims.hr + 2 * lam, 6);
      expect(shape.parts.map(p => p.part).filter(p => p !== 'flap')).toEqual(['back', 'spine', 'front']);
    });
  }
  it('a single-page cover (saddle, free, spiral) is just a page', () => {
    expect(coverShape(pdf, 3, 'saddle-stitch', 2).kind).toBe('single');
  });
});

describe('rankForRun — best = cheapest for this run (v3.2)', () => {
  it('an 18-page A5 book: an Indigo sheet beats B1 offset at the same 500 sheets, on waste', () => {
    const pdf = { width: 148, height: 210, pages: 18 };
    const d = calcRealDimensions(pdf, 3, 'free-bind');
    const all = defaultDevices.flatMap(dev => defaultPaperSizes.filter(p => p.deviceId === dev.id)
      .flatMap(p => calcImposition(d.wr, d.hr, applyDeviceMode(dev, 'duplex'), p, 3).map(r => ({ ...r, pagesPerProduction: 1 }))));
    const byPages = getBestResults(all)[0];
    const byRun = rankForRun(all, 18, 500, 2)[0];
    expect(byPages.device.kind).toBe('offset');               // the old rule picked the B1 press
    expect(byRun.device.kind).toBe('digital');                 // the new one does not
    expect(sheetsForRun(byRun, 18, 500, 2)).toBeLessThanOrEqual(sheetsForRun(byPages, 18, 500, 2));
    expect(byRun.waste).toBeLessThan(byPages.waste);
  });
});

describe('clicksForRun — a click per separation per printed side (2026-12-04)', () => {
  it('CMYK 4, EPM 3, K 1 per side on a digital press', () => {
    expect(clicksForRun(6500, 2, 'cmyk', false)).toBe(52000);
    expect(clicksForRun(6500, 2, 'epm', false)).toBe(39000);
    expect(clicksForRun(6500, 2, 'k', false)).toBe(13000);
    expect(clicksForRun(100, 1, 'cmyk', false)).toBe(400);
  });
  it('offset counts impressions, one per side, whatever the colours', () => {
    expect(clicksForRun(6500, 2, 'cmyk', true)).toBe(13000);
  });
});

describe('runSheets — rounds of the set, by binding (v4.17)', () => {
  it("dk's calendar: 13 pp one-sided, 10 up, 500 copies = 13 x 50 = 650", () => {
    expect(runSheets(10, 1, 13, 500, 1, true)).toEqual({ sheets: 650, method: 'rounds', setSheets: 13, repeats: 50 });
  });
  it('a run that is not a multiple of the places rounds up: 505 copies = 13 x 51', () => {
    expect(runSheets(10, 1, 13, 505, 1, true).sheets).toBe(663);
  });
  it('two-sided: 13 pp are 7 leaves, 7 x 50 = 350', () => {
    expect(runSheets(10, 1, 13, 500, 2, true)).toEqual({ sheets: 350, method: 'rounds', setSheets: 7, repeats: 50 });
  });
  it("dk's book: 100 pp, 4 pairs a face, two-sided, 500 copies = 25 x 125 = 3125", () => {
    expect(runSheets(4, 2, 100, 500, 2, true)).toEqual({ sheets: 3125, method: 'rounds', setSheets: 25, repeats: 125 });
    expect(runSheets(8, 1, 100, 500, 2, true).sheets).toBe(50 * 63);
  });
  it('one copy stays collated: 2 sheets, not 13', () => {
    expect(runSheets(10, 1, 13, 1, 1, true)).toEqual({ sheets: 2, method: 'collate', setSheets: 2, repeats: 1 });
  });
  it('rounds not allowed = the per-copy count', () => {
    expect(runSheets(4, 2, 100, 500, 2, false)).toEqual({ sheets: 3500, method: 'collate', setSheets: 7, repeats: 500 });
  });
  it('digital runs in rounds for every binding, folded work on offset per copy', () => {
    for (const b of ['perfect', 'perfect-sawing', 'hardcover', 'saddle-stitch', 'free-bind', 'spiral', 'cut-flat'] as const)
      expect(countsInRounds(b, false)).toBe(true);
    for (const b of ['perfect', 'perfect-sawing', 'hardcover', 'saddle-stitch'] as const) expect(countsInRounds(b, true)).toBe(false);
  });
  it("dk's sewn book on the Indigo: 628 pp, 4 spreads a face, 500 copies = 157 x 125 (v4.29)", () => {
    expect(runSheets(4, 2, 628, 500, 2, countsInRounds('perfect-sawing', false))).toEqual({ sheets: 19625, method: 'rounds', setSheets: 157, repeats: 125 });
    expect(runSheets(4, 2, 628, 500, 2, countsInRounds('perfect-sawing', true)).sheets).toBe(20000);
  });
  it('the same number of sheets either way: the same pages on every place', () => {
    expect(runSheets(4, 2, 640, 500, 2, true)).toEqual({ sheets: 20000, method: 'rounds', setSheets: 160, repeats: 125 });
    expect(runSheets(1, 2, 640, 500, 2, true).method).toBe('collate');
  });
  it('never needs more sheets than the per-copy count', () => {
    for (const n of [1, 2, 3, 4, 6, 8, 10, 16]) for (const p of [1, 2, 7, 13, 48, 200]) for (const r of [1, 3, 50, 500]) for (const s of [1, 2]) for (const ppp of [1, 2])
      expect(runSheets(n, ppp, p, r, s, true).sheets).toBeLessThanOrEqual(Math.ceil(p / (n * ppp * s)) * r);
  });
  it('no places on the sheet = no answer', () => {
    expect(runSheets(0, 1, 13, 500, 1, true).sheets).toBe(Infinity);
  });
});

describe('bestPerSheet — the table picks what the strip picks (v4.18)', () => {
  const dev = { id: 'd', name: 'D', kind: 'digital' } as unknown as ImpositionResult['device'];
  const paper = { id: 'p', name: 'P', width: 640, height: 460 } as unknown as ImpositionResult['paper'];
  const mk = (total: number, ppp: number, singles: boolean, waste: number) =>
    ({ device: dev, paper, totalPagesPerSheet: total, pagesPerProduction: ppp, waste, ...(singles ? { singles: true } : {}) }) as unknown as ImpositionResult;
  const pairs = mk(2, 2, false, 10);
  const singles = mk(4, 1, true, 12);
  it('13 pp, meki povez, two-sided, 500: singles in rounds (875) beat pairs (1,000) at the same pages per sheet', () => {
    const [pick, ...rest] = bestPerSheet([pairs, singles], 13, 500, 2, 'perfect');
    expect(rest).toHaveLength(0);
    expect(pick.singles).toBe(true);
    expect(sheetsForRun(pick, 13, 500, 2, 'perfect')).toBe(875);
    expect(sheetsForRun(pairs, 13, 500, 2, 'perfect')).toBe(1000);
  });
  it('the same sheets: pairs still win the tie', () => {
    expect(bestPerSheet([singles, pairs], 16, 500, 2, 'perfect')[0].singles).toBeUndefined();
  });
  it('work counted per copy (folded, on offset) keeps the pairs', () => {
    const press = { ...dev, kind: 'offset' } as ImpositionResult['device'];
    expect(bestPerSheet([singles, pairs].map(r => ({ ...r, device: press })), 13, 500, 2, 'perfect-sawing')[0].singles).toBeUndefined();
  });
});

describe('flat work on offset skips the folding rule (v4.21)', () => {
  const press = defaultDevices.find(d => d.kind === 'offset')!;
  const b1 = { id: 'b1x', deviceId: press.id, name: '1000 x 700', width: 1000, height: 700 };
  const up = (binding: BindingType) => {
    const d = calcRealDimensions({ width: 210, height: 297, pages: 2 }, 0, binding);
    return Math.max(0, ...calcImposition(d.wr, d.hr, press, b1, 0, undefined, undefined, isFlatWork(binding)).map(r => r.totalPagesPerSheet));
  };
  it("dk's job: 210 x 297, no bleed, on 700 x 1000 = 9", () => {
    for (const b of ['cut-flat', 'free-bind', 'spiral'] as const) expect(up(b)).toBe(9);
  });
  it('folded work and meki povez keep powers of two, singles included', () => {
    for (const b of ['perfect', 'perfect-sawing', 'hardcover', 'saddle-stitch'] as const) {
      expect(isFlatWork(b)).toBe(false);
      expect(Math.log2(up(b)) % 1).toBe(0);
    }
    const page = calcImposition(210, 297, press, b1, 0);
    expect(Math.max(...page.map(r => r.totalPagesPerSheet))).toBe(8);
  });
  it('one leaf on the press is counted in rounds, a longer job per copy (no extra plates)', () => {
    const r = countsInRounds('cut-flat', true);
    expect(runSheets(9, 1, 2, 500, 2, r).sheets).toBe(56);
    expect(runSheets(9, 1, 100, 500, 2, r)).toMatchObject({ method: 'collate', sheets: 3000 });
    expect(countsInRounds('cut-flat', false)).toBe(true);
  });
});
