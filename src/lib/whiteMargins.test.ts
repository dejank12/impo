import { describe, it, expect } from 'vitest';
import { inkBounds, classifyBasis, planMarginRelief, type WhiteMarginScan } from './whiteMargins';
import { calcImposition } from './calculations';
import { defaultDevices } from './defaultData';
import type { PaperSize } from './types';

/** RGB raster helper: white page, optional ink rectangle painted into it. */
const raster = (w: number, h: number, ink?: { x0: number; y0: number; x1: number; y1: number }, value = 0) => {
  const px = new Uint8Array(w * h * 3).fill(255);
  if (ink) {
    for (let y = ink.y0; y < ink.y1; y++) {
      for (let x = ink.x0; x < ink.x1; x++) {
        const i = (y * w + x) * 3;
        px[i] = px[i + 1] = px[i + 2] = value;
      }
    }
  }
  return px;
};

describe('inkBounds', () => {
  it('finds the inked rectangle and ignores the white around it', () => {
    expect(inkBounds(raster(100, 80, { x0: 10, y0: 6, x1: 90, y1: 70 }), 100, 80, 3))
      .toEqual({ x0: 10, y0: 6, x1: 90, y1: 70 });
  });

  it('reports nothing for a blank page — and for one painted white', () => {
    expect(inkBounds(raster(50, 50), 50, 50, 3)).toBeNull();
    // the artefact case: a white object covering the whole page is NOT ink
    expect(inkBounds(raster(50, 50, { x0: 0, y0: 0, x1: 50, y1: 50 }, 255), 50, 50, 3)).toBeNull();
  });

  it('ignores near-white fringes but keeps faint real tints', () => {
    expect(inkBounds(raster(40, 40, { x0: 5, y0: 5, x1: 35, y1: 35 }, 250), 40, 40, 3)).toBeNull();
    expect(inkBounds(raster(40, 40, { x0: 5, y0: 5, x1: 35, y1: 35 }, 240), 40, 40, 3))
      .toEqual({ x0: 5, y0: 5, x1: 35, y1: 35 });
  });

  it('treats fully transparent pixels as unpainted', () => {
    const px = new Uint8Array(10 * 10 * 4); // all zero: black but alpha 0
    expect(inkBounds(px, 10, 10, 4)).toBeNull();
  });
});

describe('classifyBasis', () => {
  it('tells a trim-sized page from one with the bleed baked in', () => {
    expect(classifyBasis(210, 297, 210, 297, 3)).toBe('trim');
    expect(classifyBasis(216, 303, 210, 297, 3)).toBe('trim+bleed');
    expect(classifyBasis(230, 320, 210, 297, 3)).toBe('unknown');
  });
});

describe('planMarginRelief', () => {
  const dev = defaultDevices.find(d => d.id === 'd2')!; // HP Indigo, 11/3 mm margins
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '660x920', width: 660, height: 920 };
  const scan = (margins: number[]): WhiteMarginScan => ({
    basis: 'trim',
    pageW: 210, pageH: 297,
    pages: margins.map((m, i) => ({ page: i + 1, left: m, right: m, top: m, bottom: m, blank: false })),
  });
  // 216 x 303 productions; how many fit at a given relief.
  const pagesAt = (s: number, l: number) => {
    const r = calcImposition(216, 303, dev, paper, 3, { short: s, long: l });
    return r.length ? Math.max(...r.map(x => x.totalPagesPerSheet)) : 0;
  };
  const baseline = pagesAt(0, 0);

  it('uses the worst page when every page is generous', () => {
    const plan = planMarginRelief(scan(Array(20).fill(12)), 3, 1, baseline, pagesAt);
    expect(plan).not.toBeNull();
    expect(plan!.offenders).toEqual([]);
    expect(plan!.shortWhite).toBe(12);
    expect(plan!.shortRelief).toBe(12 + 3 - 1); // white + bleed - safety
    expect(pagesAt(plan!.shortRelief, plan!.longRelief)).toBeGreaterThan(baseline);
  });

  it('names the few pages that break the rule rather than giving up on the gain', () => {
    const margins = Array(20).fill(12);
    margins[6] = 0.4;   // page 7 — an artefact, or genuinely full-bleed
    margins[13] = 1.1;  // page 14
    const plan = planMarginRelief(scan(margins), 3, 1, baseline, pagesAt);
    expect(plan).not.toBeNull();
    expect(plan!.offenders).toEqual([7, 14]);
    expect(plan!.shortWhite).toBe(12);
  });

  it('stays silent when the relief buys nothing, and when the basis is unknown', () => {
    const huge: PaperSize = { id: 'q', deviceId: 'd2', name: '900x1200', width: 900, height: 1200 };
    const pagesHuge = (s: number, l: number) => {
      const r = calcImposition(216, 303, dev, huge, 3, { short: s, long: l });
      return r.length ? Math.max(...r.map(x => x.totalPagesPerSheet)) : 0;
    };
    // margins so tight the relief cannot add a column on a sheet with slack anyway
    expect(planMarginRelief(scan(Array(20).fill(0)), 3, 1, pagesHuge(0, 0), pagesHuge)).toBeNull();
    expect(planMarginRelief({ ...scan([12]), basis: 'unknown' }, 3, 1, baseline, pagesAt)).toBeNull();
  });

  it('never hands back more relief than the machine margin', () => {
    const plan = planMarginRelief(scan(Array(10).fill(80)), 3, 1, baseline, pagesAt);
    expect(plan).not.toBeNull();
    // 11 mm short margin / 3 mm long: the layout can only ever use that much
    const r = calcImposition(216, 303, dev, paper, 3, { short: plan!.shortRelief, long: plan!.longRelief });
    for (const res of r) {
      expect(res.printableWidth).toBeLessThanOrEqual(paper.width - 2 * 3);
      expect(res.printableHeight).toBeLessThanOrEqual(paper.height - 2 * 3);
    }
  });
});

describe('end to end on the measured test file', () => {
  // zz-margins.pdf as measured by PyMuPDF, independently of the app:
  // 20 A4 pages with ~14.8 mm of white, page 7 full-bleed (0.0), and page 13
  // carrying a full-page WHITE rectangle that must not count as ink.
  const dev = defaultDevices.find(d => d.id === 'd2')!; // Indigo, 11/3 mm
  // A real Indigo sheet where the margin is worth having: 640 x 440 fits 2 A4
  // productions normally and 4 once the outer ones may hang over the margin.
  const paper: PaperSize = { id: 'p', deviceId: 'd2', name: '640 x 440', width: 640, height: 440 };
  const scan: WhiteMarginScan = {
    basis: 'trim',
    pageW: 210, pageH: 297,
    pages: Array.from({ length: 20 }, (_, i) => {
      const white = i === 6 ? 0 : 14.8;      // page 7 is the genuine offender
      return { page: i + 1, left: white, right: white, top: white, bottom: white, blank: false };
    }),
  };
  const pagesAt = (s: number, l: number) => {
    const r = calcImposition(216, 303, dev, paper, 3, { short: s, long: l });
    return r.length ? Math.max(...r.map(x => x.totalPagesPerSheet)) : 0;
  };

  it('one full-bleed page does not veto the gain — it gets named', () => {
    const baseline = pagesAt(0, 0);
    const plan = planMarginRelief(scan, 3, 1, baseline, pagesAt);
    expect(plan).not.toBeNull();
    expect(plan!.offenders).toEqual([7]);          // only the full-bleed page
    expect(plan!.shortWhite).toBeCloseTo(14.8, 6);
    expect(plan!.shortRelief).toBeCloseTo(16.8, 6); // 14.8 white + 3 bleed - 1 safety
    expect(baseline).toBe(2);
    expect(pagesAt(plan!.shortRelief, plan!.longRelief)).toBe(4); // a real doubling
  });

  it('with no offender allowed there is no gain at all — that is the point of allowing them', () => {
    const worstOnly: WhiteMarginScan = { ...scan, pages: scan.pages.map(p => ({ ...p, left: 0, right: 0, top: 0, bottom: 0 })) };
    expect(planMarginRelief(worstOnly, 3, 1, pagesAt(0, 0), pagesAt)).toBeNull();
  });

  it('the relief is capped by the machine margin, never beyond the sheet', () => {
    const plan = planMarginRelief(scan, 3, 1, pagesAt(0, 0), pagesAt)!;
    const res = calcImposition(216, 303, dev, paper, 3, { short: plan.shortRelief, long: plan.longRelief });
    // calcImposition always works short-side-across, so compare against that.
    const short = Math.min(paper.width, paper.height);
    const long = Math.max(paper.width, paper.height);
    for (const r of res) {
      // 16.8 mm of relief was offered, but the press only has its own margin to
      // give: the printable area can never exceed the sheet minus the cut marks.
      expect(r.printableWidth).toBeLessThanOrEqual(short - 2 * 3);
      expect(r.printableHeight).toBeLessThanOrEqual(long - 2 * 3);
      // and with full relief it reaches exactly that, not more
      expect(r.printableWidth).toBe(short - 2 * 3);
    }
  });
});
