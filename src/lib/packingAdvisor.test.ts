import { describe, it, expect } from 'vitest';
import { axisPlans, allPackingOptions, adviseImposition, verifyOption, choiceFromOption, calcWithChoice, MIN_WHITE_TRIM_MM } from './packingAdvisor';
import { calcImposition } from './calculations';
import { defaultDevices, defaultPaperSizes } from './defaultData';
import type { PaperSize, PrintDevice } from './types';
import type { PackingOption } from './packingAdvisor';
import type { WhiteMarginScan } from './whiteMargins';

const ricoh: PrintDevice = { id: 'r', name: 'Ricoh', shortSideMargin: 5, longSideMargin: 5, kind: 'digital' } as PrintDevice;
const sra3: PaperSize = { id: 's', deviceId: 'r', name: '320×450', width: 320, height: 450 };
const A5 = { width: 148, height: 210, pages: 100 };

describe('axisPlans', () => {
  it('keeps full bleed when it fits, narrows only as far as needed', () => {
    // 304 mm printable, 148 mm pages, 3 mm bleed: 2 need 308 at full bleed.
    const p = axisPlans(304, 0, 148, 3, true);
    expect(p.map(a => [a.n, a.tier, a.gap])).toEqual([[1, 'full', 6], [2, 'narrow', 2]]);
  });

  it('goes trim to trim only when nothing else fits', () => {
    // 297 mm: two 148s leave 1 mm → gap 1 mm, below the 2 mm a cut with bleed needs
    const p = axisPlans(297 + 6, 0, 148, 3, true).find(a => a.n === 2)!;
    expect(p.tier).toBe('trim');
    expect(p.gap).toBe(1);
  });

  it('prefers a narrower gap over hanging into the machine margin', () => {
    const p = axisPlans(304, 5, 148, 3, true).find(a => a.n === 2)!;
    expect(p).toMatchObject({ tier: 'narrow', relief: 0 });
  });

  it('never narrows below the job bleed when the bleed is already ≤ 1 mm', () => {
    // 298 mm: two 148s + 1 mm bleed each outer side leave a 0 mm gap
    const p = axisPlans(298, 0, 148, 1, true);
    expect(p.find(a => a.n === 2)).toMatchObject({ tier: 'trim', gap: 0 });
  });
});

describe('allPackingOptions — full tier agrees with calcImposition', () => {
  it('on every real device × sheet, for a 170×240 perfect-bound job', () => {
    const pdf = { width: 170, height: 240, pages: 200 };
    const opts = allPackingOptions({ pdf, bleed: 3, cutMarks: 3, binding: 'perfect', devices: defaultDevices, papers: defaultPaperSizes });
    for (const d of defaultDevices) for (const s of defaultPaperSizes.filter(p => p.deviceId === d.id)) {
      const ref = calcImposition(2 * 170 + 4 + 6, 246, d, s, 3);
      const refBest = ref.length ? Math.max(...ref.map(r => r.totalPagesPerSheet)) : 0;
      const mine = opts.filter(o => o.device.id === d.id && o.paper.id === s.id && o.variant === 'bound' && o.cls === 0);
      const mineBest = mine.length ? Math.max(...mine.map(o => o.productions)) : 0;
      expect([d.id, s.name, mineBest]).toEqual([d.id, s.name, refBest]);
    }
  });
});

describe('adviseImposition', () => {
  it('A5 on SRA3: 2 up at full bleed, 4 up with a 2 mm gap — no white needed', () => {
    const r = adviseImposition({ pdf: A5, bleed: 3, cutMarks: 3, binding: 'free-bind', devices: [ricoh], papers: [sra3] });
    expect(r.baseline?.pages).toBe(2);
    const top = r.better[0];
    expect(top.pages).toBe(4);
    expect(top.cls).toBe(1);
    expect(top.need).toEqual({ side: 0, headFoot: 0 });
    expect(verifyOption(top, null)).toEqual({ status: 'none' });
  });

  it('lists a harder option only if it gains pages', () => {
    const r = adviseImposition({ pdf: A5, bleed: 3, cutMarks: 3, binding: 'free-bind', devices: [ricoh], papers: [sra3] });
    const bySheet = [...r.better].sort((a, b) => b.pages - a.pages);
    for (let i = 1; i < bySheet.length; i++) {
      expect(bySheet[i].pages).toBeLessThan(bySheet[i - 1].pages);
      expect(bySheet[i].cls).toBeLessThan(bySheet[i - 1].cls);
    }
  });

  it('judges each sheet against itself, not against the biggest sheet', () => {
    const b1: PaperSize = { id: 'b1', deviceId: 'r', name: '700×1000', width: 700, height: 1000 };
    const big: PrintDevice = { ...ricoh, maxSheetWidth: 1000 } as PrintDevice;
    const r = adviseImposition({ pdf: A5, bleed: 3, cutMarks: 3, binding: 'free-bind', devices: [big], papers: [sra3, b1] });
    const onSra3 = r.better.find(o => o.paper.id === 's');
    expect(onSra3).toMatchObject({ pages: 4, sheetBaseline: 2 });
  });

  it('a conditional option states the white it needs', () => {
    // 155 mm pages, no cut marks to give: two across need 316 > 310 and no gap fits → machine margin
    const r = adviseImposition({ pdf: { width: 155, height: 210, pages: 10 }, bleed: 3, cutMarks: 0, binding: 'free-bind', devices: [ricoh], papers: [sra3] });
    const cond = r.better.find(o => o.cls === 2 || o.cls === 3);
    expect(cond).toBeDefined();
    expect(Math.max(cond!.need.side, cond!.need.headFoot)).toBeGreaterThan(0);
  });

  it('offers smaller cut marks as a settings change, not a file condition', () => {
    // 150 mm pages at 3 mm marks: 2 across needs the margin; at 1 mm marks a 2 mm gap fits —
    // it gives up only as much of the marks as it needs
    const r = adviseImposition({ pdf: { width: 150, height: 210, pages: 10 }, bleed: 3, cutMarks: 3, binding: 'free-bind', devices: [ricoh], papers: [sra3] });
    const top = r.better[0];
    expect(top).toMatchObject({ pages: 4, cls: 1, cutMarks: 1, need: { side: 0, headFoot: 0 } });
  });
});

describe('adviseImposition — near-identical sheets', () => {
  it('drops a harder option when a sheet ≤ 10 % bigger gets the same pages easier', () => {
    const s460: PaperSize = { ...sra3, id: 'a', name: '320×460', height: 460 };
    const s440: PaperSize = { ...sra3, id: 'b', name: '320×440', height: 440 };
    const r = adviseImposition({ pdf: A5, bleed: 3, cutMarks: 3, binding: 'free-bind', devices: [ricoh], papers: [s440, s460] });
    const four = r.better.filter(o => o.pages === 4);
    expect(four).toHaveLength(1);
    // 440 also runs short down the sheet (432 needed, 424 printable) → machine margin;
    // 460 needs only the narrower gap, and is under 10 % bigger
    expect(four[0].paper.id).toBe('a');
  });
});

describe('verifyOption', () => {
  const scan = (pages: { left: number; right: number; top: number; bottom: number }[]): WhiteMarginScan => ({
    basis: 'trim', pageW: 150, pageH: 210,
    pages: pages.map((p, i) => ({ page: i + 1, blank: false, ...p })),
  });
  const r = adviseImposition({ pdf: { width: 155, height: 210, pages: 3 }, bleed: 3, cutMarks: 0, binding: 'free-bind', devices: [ricoh], papers: [sra3] });
  // 155 mm pages, no marks to give: two across need the machine margin → white at the outer sides
  const opt = r.better.find(o => o.need.side > 0 || o.need.headFoot > 0)!;

  it('confirms when every page carries the white, names the pages that do not', () => {
    const ok = scan([{ left: 10, right: 10, top: 10, bottom: 10 }, { left: 5, right: 5, top: 5, bottom: 5 }]);
    expect(verifyOption(opt, ok)).toEqual({ status: 'confirmed' });
    const bad = scan([{ left: 10, right: 10, top: 10, bottom: 10 }, { left: 0, right: 10, top: 10, bottom: 10 }]);
    expect(verifyOption(opt, bad)).toEqual({ status: 'fails', offenders: [2] });
  });

  it('refuses to judge a page box it cannot place against the trim', () => {
    expect(verifyOption(opt, { ...scan([]), basis: 'unknown' })).toEqual({ status: 'unknownBasis' });
    expect(verifyOption(opt, null)).toEqual({ status: 'unverified' });
  });

  it('a pair only needs white at the fore-edge; a single on both sides', () => {
    const pair = { ...opt, variant: 'bound' as const, productions: 1, pages: 2, need: { side: MIN_WHITE_TRIM_MM, headFoot: 0 } };
    // page 1 (recto) white on the right only, page 2 (verso) on the left only
    const s = scan([{ left: 0, right: 8, top: 20, bottom: 20 }, { left: 8, right: 0, top: 20, bottom: 20 }]);
    expect(verifyOption(pair, s)).toEqual({ status: 'confirmed' });
    const single = { ...pair, productions: 2, pages: 2 };
    expect(verifyOption(single, s)).toEqual({ status: 'fails', offenders: [1, 2] });
  });
});

describe('Use this — the round trip (ImpoZilla: the engine is the oracle)', () => {
  it('every option, applied as settings, recalculates to the pages it promised', () => {
    const jobs = [
      { pdf: { width: 148, height: 210, pages: 100 }, binding: 'free-bind' as const, bleed: 3, cut: 3 },
      { pdf: { width: 170, height: 240, pages: 200 }, binding: 'perfect' as const, bleed: 3, cut: 3 },
      { pdf: { width: 204, height: 290, pages: 120 }, binding: 'perfect' as const, bleed: 2, cut: 3 },
      { pdf: { width: 210, height: 297, pages: 64 }, binding: 'saddle-stitch' as const, bleed: 5, cut: 2 },
      { pdf: { width: 120, height: 170, pages: 48 }, binding: 'spiral' as const, bleed: 3, cut: 3 },
    ];
    let checked = 0, shown = 0;
    const realise = (o: PackingOption, j: typeof jobs[number]) => {
      const res = calcWithChoice(j.pdf, j.bleed, j.binding, choiceFromOption(o, j.bleed), o.device, o.paper)
        .filter(r => r.orientation === o.orientation);
      return res.length ? Math.max(...res.map(r => r.totalPagesPerSheet)) : 0;
    };
    for (const j of jobs) {
      const inp = { pdf: j.pdf, bleed: j.bleed, cutMarks: j.cut, binding: j.binding, devices: defaultDevices, papers: defaultPaperSizes };
      // Any grid the solver enumerates must at least fit once applied …
      for (const o of allPackingOptions(inp)) {
        if (o.mixed) continue; // mixed applies through the mixed calc, not the grid
        const got = realise(o, j);
        if (got < o.productions) throw new Error(`${o.device.name} ${o.paper.name} ${o.orientation} ${o.cols}x${o.rows} cls${o.cls}: promised ${o.productions}, calc gives ${got}`);
        checked++;
      }
      // … and what the list SHOWS must come back exactly as promised.
      for (const o of adviseImposition(inp, 100).better) {
        if (o.mixed) continue;
        expect([o.device.name, o.paper.name, realise(o, j)]).toEqual([o.device.name, o.paper.name, o.productions]);
        shown++;
      }
    }
    expect(shown).toBeGreaterThan(5);
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('mixed orientation with less bleed (dk, 2026-12-07)', () => {
  const indigo = defaultDevices.find(d => d.id === 'd2')!;
  // 640 × 530 left the built-in list on 2026-12-14 (not in the work orders); the case stands on its own sheet.
  const sheet = { id: 'test-640x530', deviceId: 'd2', name: '640 x 530', width: 640, height: 530 };
  const job = { width: 205, height: 295, pages: 100 };
  const inp = { pdf: job, bleed: 3, cutMarks: 3, binding: 'free-bind' as const, devices: [indigo], papers: [sheet] };

  it('finds 5 up on 640 × 530 at 2 mm bleed and no crop marks, where the grid gives 4', () => {
    const better = adviseImposition(inp).better.filter(o => o.mixed);
    const five = better.find(o => o.pages === 5);
    expect(five?.mixedBleed).toBe(2);
    expect(five?.cutMarks).toBe(0);
    expect(five?.sheetBaseline).toBe(4);
  });

  it('never goes below 1 mm bleed and carries the bleed into the choice', () => {
    const all = allPackingOptions(inp).filter(o => o.mixed);
    expect(Math.min(...all.map(o => o.mixedBleed ?? 3))).toBeGreaterThanOrEqual(1);
    const five = adviseImposition(inp).better.find(o => o.mixed && o.pages === 5)!;
    expect(choiceFromOption(five, 3).mixedBleed).toBe(2);
  });
});
