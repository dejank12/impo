import { describe, it, expect } from 'vitest';
import { layoutSheet, layoutMixedSheet, sheetMargins, bandDistribute } from './sheetGeometry';
import { calcImposition, calcInterGaps, calcMixedImposition, applyDeviceMode } from './calculations';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import { ImpositionResult, PaperSize, PrintDevice } from './types';

const device = (id: string): PrintDevice => {
  const d = defaultDevices.find(x => x.id === id);
  if (!d) throw new Error(`no device ${id}`);
  return d;
};

const paper = (w: number, h: number): PaperSize => ({
  id: `p${w}x${h}`,
  deviceId: 'd1',
  name: `${w}x${h}`,
  width: w,
  height: h,
});

/** Every production must sit inside the sheet it is drawn on. */
const assertInsideSheet = (L: ReturnType<typeof layoutSheet>) => {
  for (const p of L.pages) {
    expect(p.x).toBeGreaterThanOrEqual(-0.001);
    expect(p.y).toBeGreaterThanOrEqual(-0.001);
    expect(p.x + p.w).toBeLessThanOrEqual(L.sheetW + 0.001);
    expect(p.y + p.h).toBeLessThanOrEqual(L.sheetH + 0.001);
  }
};

describe('layoutSheet', () => {
  it('renders the sheet short-side-horizontal regardless of how the stock is stored', () => {
    const landscapeStock = paper(680, 480);
    const portraitStock = paper(480, 680);
    const dev = device('d2');
    const a = calcImposition(426, 216, dev, landscapeStock, 3)[0];
    const b = calcImposition(426, 216, dev, portraitStock, 3)[0];
    const LA = layoutSheet(a, 426, 216, 3);
    const LB = layoutSheet(b, 426, 216, 3);
    expect(LA.sheetW).toBe(480);
    expect(LA.sheetH).toBe(680);
    expect(LB.sheetW).toBe(480);
    expect(LB.sheetH).toBe(680);
    expect(LA.pages).toEqual(LB.pages);
  });

  it('keeps the 680x480 / 426x216 saddle case inside the sheet (the bug that spilled onto the text)', () => {
    const dev = device('d2');
    const result = calcImposition(426, 216, dev, paper(680, 480), 3)[0];
    expect(result.cols).toBe(1);
    expect(result.rows).toBe(3);
    const L = layoutSheet(result, 426, 216, 3);
    expect(L.pages).toHaveLength(3);
    expect(L.overflow).toBe(false);
    assertInsideSheet(L);
  });

  it('reports the same gaps as calcInterGaps, and steps the grid by them', () => {
    const dev = device('d1');
    const results = calcImposition(216, 303, dev, paper(320, 450), 3);
    for (const r of results) {
      const L = layoutSheet(r, 216, 303, 3);
      const { gapH, gapV } = calcInterGaps(r, 216, 303, 3);
      expect(L.gapH).toBeCloseTo(gapH, 6);
      expect(L.gapV).toBeCloseTo(gapV, 6);
      if (r.cols > 1) {
        const xs = L.pages.filter(p => p.y === L.pages[0].y).map(p => p.x).sort((a, b) => a - b);
        expect(xs[1] - xs[0]).toBeCloseTo(L.pageW + gapH, 6);
      }
    }
  });

  it('places productions inside the printable area, never in the device margins', () => {
    const dev = device('d4'); // Canon varioPRINT — dynamic short margin
    const results = calcImposition(216, 303, dev, paper(320, 488), 3);
    for (const r of results) {
      const L = layoutSheet(r, 216, 303, 3);
      for (const p of L.pages) {
        expect(p.x).toBeGreaterThanOrEqual(L.usable.x - 0.001);
        expect(p.y).toBeGreaterThanOrEqual(L.usable.y - 0.001);
        expect(p.x + p.w).toBeLessThanOrEqual(L.usable.x + L.usable.w + 0.001);
        expect(p.y + p.h).toBeLessThanOrEqual(L.usable.y + L.usable.h + 0.001);
      }
    }
  });

  it('centres a lone production instead of butting it against the block edge', () => {
    const dev = device('d1');
    const r = calcImposition(300, 400, dev, paper(330, 480), 0)[0];
    const L = layoutSheet(r, 300, 400, 0);
    expect(L.pages).toHaveLength(1);
    const leftGap = L.pages[0].x - L.block.x;
    const rightGap = L.block.x + L.block.w - (L.pages[0].x + L.pages[0].w);
    expect(leftGap).toBeCloseTo(rightGap, 6);
  });

  it('covers every real sheet size without drawing outside the sheet', () => {
    const dev = device('d1');
    let checked = 0;
    for (const p of defaultPaperSizes) {
      for (const r of calcImposition(216, 303, dev, p, 3)) {
        assertInsideSheet(layoutSheet(r, 216, 303, 3));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('flags overflow rather than drawing outside when productions do not fit', () => {
    const dev = device('d1');
    const fake: ImpositionResult = {
      device: dev,
      paper: paper(320, 450),
      cols: 4,
      rows: 4,
      orientation: 'portrait',
      waste: 0,
      totalPagesPerSheet: 16,
      usedWidth: 0,
      usedHeight: 0,
      printableWidth: 0,
      printableHeight: 0,
    };
    const L = layoutSheet(fake, 216, 303, 3);
    expect(L.overflow).toBe(true);
  });
});

describe('sheetMargins', () => {
  it('splits the long axis into gripper and colour bar for offset presses', () => {
    const kba = device('d5');
    const m = sheetMargins(kba, 720);
    expect(m.top).toBe(kba.gripperMargin);
    expect(m.bottom).toBe(kba.colorBarMargin);
    expect(m.left).toBe(m.right);
  });
});

describe('layoutMixedSheet', () => {
  it('keeps both zones inside the sheet and cuts between them', () => {
    const dev = device('d1');
    // d1 + 610x860 is a combination where mixed actually beats single-orientation.
    const mixed = calcMixedImposition(216, 303, dev, paper(610, 860), 3);
    expect(mixed).not.toBeNull();
    if (!mixed) return;
    const L = layoutMixedSheet(mixed, 216, 303);
    expect(L.sheetW).toBeLessThanOrEqual(L.sheetH);
    for (const p of [...L.zoneA.pages, ...L.zoneB.pages]) {
      expect(p.x).toBeGreaterThanOrEqual(-0.001);
      expect(p.y).toBeGreaterThanOrEqual(-0.001);
      expect(p.x + p.w).toBeLessThanOrEqual(L.sheetW + 0.001);
      expect(p.y + p.h).toBeLessThanOrEqual(L.sheetH + 0.001);
    }
    const axis = L.cutAxis === 'x' ? 'x' : 'y';
    const size = L.cutAxis === 'x' ? 'w' : 'h';
    for (const p of L.zoneA.pages) expect(p[axis] + p[size]).toBeLessThanOrEqual(L.cutPos + 0.001);
    for (const p of L.zoneB.pages) expect(p[axis]).toBeGreaterThanOrEqual(L.cutPos - 0.001);
  });

  it('centres the assembly instead of jamming both zones against the margins', () => {
    const dev = device('d1');
    const mixed = calcMixedImposition(216, 303, dev, paper(610, 860), 3);
    expect(mixed).not.toBeNull();
    if (!mixed) return;
    const L = layoutMixedSheet(mixed, 216, 303);
    const axis = L.cutAxis === 'x' ? 'x' : 'y';
    const size = L.cutAxis === 'x' ? 'w' : 'h';
    const all = [...L.zoneA.pages, ...L.zoneB.pages];
    const first = Math.min(...all.map(p => p[axis]));
    const last = Math.max(...all.map(p => p[axis] + p[size]));
    const start = L.cutAxis === 'x' ? L.usable.x : L.usable.y;
    const end = start + (L.cutAxis === 'x' ? L.usable.w : L.usable.h);
    // Equal air before the first production and after the last one.
    expect(first - start).toBeCloseTo(end - last, 6);

    // ...and each zone symmetric on the perpendicular axis, whether its
    // productions are spread across the sheet or a lone one is centred.
    const oAxis = L.cutAxis === 'x' ? 'y' : 'x';
    const oSize = L.cutAxis === 'x' ? 'h' : 'w';
    const oStart = L.cutAxis === 'x' ? L.usable.y : L.usable.x;
    const oEnd = oStart + (L.cutAxis === 'x' ? L.usable.h : L.usable.w);
    for (const zone of [L.zoneA, L.zoneB]) {
      const top = Math.min(...zone.pages.map(p => p[oAxis]));
      const bottom = Math.max(...zone.pages.map(p => p[oAxis] + p[oSize]));
      expect(top - oStart).toBeCloseTo(oEnd - bottom, 6);
    }
  });

  it('spreads productions inside a zone so the drawn gap is the reported gap', () => {
    const dev = device('d2');
    const cutMarks = 3;
    const mixed = calcMixedImposition(110, 216, dev, paper(560, 400), cutMarks);
    expect(mixed).not.toBeNull();
    if (!mixed) return;
    const L = layoutMixedSheet(mixed, 110, 216, cutMarks);

    for (const [zone, zl] of [[mixed.zoneA, L.zoneA], [mixed.zoneB, L.zoneB]] as const) {
      // Whatever gap is reported is the gap between the rectangles drawn.
      if (zone.cols > 1) {
        const xs = [...new Set(zl.pages.map(p => +p.x.toFixed(6)))].sort((m, n) => m - n);
        expect(xs[1] - (xs[0] + zl.pageW)).toBeCloseTo(zl.gapH, 6);
      }
      if (zone.rows > 1) {
        const ys = [...new Set(zl.pages.map(p => +p.y.toFixed(6)))].sort((m, n) => m - n);
        expect(ys[1] - (ys[0] + zl.pageH)).toBeCloseTo(zl.gapV, 6);
      }
      // A gap is never reported as a negative distance.
      expect(zl.gapH).toBeGreaterThanOrEqual(0);
      expect(zl.gapV).toBeGreaterThanOrEqual(0);
    }

    // The spread axis is banded: outer gap g at both ends, 2g between.
    const spread = L.cutAxis === 'x' ? 'y' : 'x';
    const size = L.cutAxis === 'x' ? 'h' : 'w';
    const start = L.cutAxis === 'x' ? L.usable.y : L.usable.x;
    const end = start + (L.cutAxis === 'x' ? L.usable.h : L.usable.w);
    for (const zl of [L.zoneA, L.zoneB]) {
      const lead = Math.min(...zl.pages.map(p => p[spread])) - start;
      const trail = end - Math.max(...zl.pages.map(p => p[spread] + p[size]));
      expect(lead).toBeCloseTo(zl.edgeOtherGap, 6);
      expect(trail).toBeCloseTo(zl.edgeOtherGap, 6);
      const inner = L.cutAxis === 'x' ? zl.gapV : zl.gapH;
      if (inner > 0) expect(inner).toBeCloseTo(2 * zl.edgeOtherGap, 6);
      expect(lead).toBeGreaterThanOrEqual(cutMarks - 0.001); // else `tight`
      expect(zl.tight).toBe(false);
    }
  });
});

describe('bandDistribute', () => {
  // dk's worked example: two 285 mm productions and three 205 mm productions
  // down a 750 mm sheet.
  it('splits the slack into 2N units — one per outer edge, two between', () => {
    const pair = bandDistribute(2, 285, 750);
    expect(pair.edge).toBeCloseTo(45, 6);
    expect(pair.gap).toBeCloseTo(90, 6);
    expect(45 + 285 + 90 + 285 + 45).toBe(750);

    const triple = bandDistribute(3, 205, 750);
    expect(triple.edge).toBeCloseTo(22.5, 6);
    expect(triple.gap).toBeCloseTo(45, 6);
    expect(22.5 + 205 + 45 + 205 + 45 + 205 + 22.5).toBe(750);
  });

  it('centres a lone production and refuses to fake a fit', () => {
    const one = bandDistribute(1, 200, 300);
    expect(one.edge).toBeCloseTo(50, 6);
    expect(one.gap).toBeCloseTo(100, 6); // unused for a single production

    const tooBig = bandDistribute(3, 300, 500);
    expect(tooBig.fits).toBe(false);
    expect(tooBig.gap).toBe(0);
  });
});

describe('symmetric layout (ImpoZilla rule, v2.5)', () => {
  it('2 × 2 singles on HP Indigo 705 × 520: equal edges, gaps twice the edge', () => {
    const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
    const sheet = defaultPaperSizes.find(p => p.deviceId === 'd2' && p.width === 705 && p.height === 520)!;
    const r = calcImposition(216, 246, dev, sheet, 3).find(x => x.orientation === 'portrait' && x.cols === 2 && x.rows === 2)!;
    const L = layoutSheet(r, 216, 246, 3);
    const xs = [...new Set(L.pages.map(p => p.x))].sort((a, b) => a - b);
    const ys = [...new Set(L.pages.map(p => p.y))].sort((a, b) => a - b);
    const left = xs[0] - L.block.x, right = L.block.x + L.block.w - (xs[1] + L.pageW);
    const top = ys[0] - L.block.y, bottom = L.block.y + L.block.h - (ys[1] + L.pageH);
    expect(left).toBeCloseTo(right, 6);
    expect(top).toBeCloseTo(bottom, 6);
    expect(L.gapH).toBeCloseTo(2 * left, 6);
    expect(L.gapV).toBeCloseTo(2 * top, 6);
    expect(left).toBeGreaterThan(0);
  });

  it('a chosen (narrower) gap stays exact and the block is centred', () => {
    const dev = applyDeviceMode(defaultDevices.find(d => d.id === 'd2')!, 'duplex');
    const sheet = defaultPaperSizes.find(p => p.deviceId === 'd2' && p.width === 705 && p.height === 520)!;
    const r = calcImposition(216, 246, dev, sheet, 3, undefined, { short: -4, long: 0 }).find(x => x.cols === 2)!;
    const L = layoutSheet(r, 216, 246, 3);
    const xs = [...new Set(L.pages.map(p => p.x))].sort((a, b) => a - b);
    expect(xs[1] - (xs[0] + L.pageW)).toBeCloseTo(-4, 6);
    const left = xs[0] - L.block.x, right = L.block.x + L.block.w - (xs[xs.length - 1] + L.pageW);
    expect(left).toBeCloseTo(right, 6);
  });
});
