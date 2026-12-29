// "Best imposition, all options" — the one list dk asked for (2026-09-25).
//
// The app used to answer the packing question in separate panels, each with its
// own assumptions: the main calc (full bleed, butted productions), the singles
// check (perfect binding), mixed orientation (only when ticked) and the machine
// margin offer (only after a scan). This tries all of them on every selected
// device × sheet, plus the move none of them made: closing the gap BETWEEN
// productions.
//
// dk's rule: only as tight as it has to be. Full bleed is kept wherever it
// fits; the gap is narrowed only when that buys another column or row, and
// only as far as needed. So per axis the solver walks, for each column count:
//
//   0 full        gap = 2 × bleed                         no condition
//   1 narrower    gap ≥ 2 × MIN_CUT_BLEED_MM, < 2 × bleed  no white needed —
//                 each page keeps ≥ 1 mm of bleed at the cut
//   2 margin      productions hang into the press margin   white at the outer edges
//   3 narrower + margin
//   4 trim-to-trim  gap < 2 mm, one cut serves both pages  white ≥ MIN_WHITE_TRIM_MM
//                                                          on the butting edges
//   5 trim-to-trim + margin
//
// and keeps the first that fits. Conditions are stated in millimetres of white
// on the page's edges, so they can be checked by eye with no PDF loaded, or
// against a white-margin scan (see verifyOption).
//
// Never applied automatically, same as the singles alternative: these change
// the cutting, and the operator decides.
import {
  calcImposition, calcMixedImposition, calcRealDimensions, getEffectiveShortMargin,
  getGutter, getLongAxisMargin, isFlatWork, maxMarginRelief, pagesPerProduction,
} from './calculations';
import type { BindingType, MixedImpositionResult, PaperSize, PdfInfo, PrintDevice } from './types';
import type { WhiteMarginScan } from './whiteMargins';

/** Bleed each page keeps at a cut between two productions. */
export const MIN_CUT_BLEED_MM = 1;
/** White a page edge needs when neighbours butt trim to trim (one cut, no bleed). */
export const MIN_WHITE_TRIM_MM = 3;
/** Same allowance the singles check uses for hanging into the machine margin. */
const RELIEF_SAFETY_MM = 1;

export type GapTier = 'full' | 'narrow' | 'trim';

export interface AxisPlan {
  n: number;
  /** Gap between neighbouring productions, trim to trim (mm). */
  gap: number;
  /** Per outer side, how far the productions hang into the machine margin. */
  relief: number;
  tier: GapTier;
  /** 0..5, see the header. */
  severity: number;
}

const floor1 = (x: number) => Math.floor(x * 10 + 1e-6) / 10;
const ceil1 = (x: number) => Math.ceil(x * 10 - 1e-6) / 10;

/**
 * For every production count along one axis, the least demanding way to fit
 * it. `P0` is the printable length with no relief, `rMax` the most the press
 * margin can give per side, `t` the production's trim length on this axis.
 */
export function axisPlans(P0: number, rMax: number, t: number, bleed: number, tight: boolean): AxisPlan[] {
  if (t <= 0 || P0 <= 0) return [];
  const b = Math.max(0, bleed);
  const len = (n: number, g: number) => n * t + (n - 1) * g + 2 * b;
  const nMax = tight
    ? Math.floor((P0 + 2 * rMax - 2 * b) / t + 1e-9)
    : Math.floor((P0 + 2 * rMax) / (t + 2 * b) + 1e-9);
  const canNarrow = tight && b > MIN_CUT_BLEED_MM;
  const out: AxisPlan[] = [];
  for (let n = 1; n <= nMax; n++) {
    const inner = n >= 2;
    const gFit = inner ? (P0 - 2 * b - n * t) / (n - 1) : Infinity;
    const reliefFor = (g: number) => Math.max(0, (len(n, g) - P0) / 2);
    let plan: AxisPlan | null = null;
    if (len(n, 2 * b) <= P0 + 1e-9) plan = { n, gap: 2 * b, relief: 0, tier: 'full', severity: 0 };
    else if (inner && canNarrow && gFit >= 2 * MIN_CUT_BLEED_MM) plan = { n, gap: floor1(gFit), relief: 0, tier: 'narrow', severity: 1 };
    else if (reliefFor(2 * b) <= rMax + 1e-9) plan = { n, gap: 2 * b, relief: Math.min(rMax, ceil1(reliefFor(2 * b))), tier: 'full', severity: 2 };
    else if (inner && canNarrow && reliefFor(2 * MIN_CUT_BLEED_MM) <= rMax + 1e-9) {
      plan = { n, gap: 2 * MIN_CUT_BLEED_MM, relief: Math.min(rMax, ceil1(reliefFor(2 * MIN_CUT_BLEED_MM))), tier: 'narrow', severity: 3 };
    } else if (inner && tight && gFit >= 0) plan = { n, gap: floor1(gFit), relief: 0, tier: 'trim', severity: 4 };
    else if (inner && tight && reliefFor(0) <= rMax + 1e-9) plan = { n, gap: 0, relief: Math.min(rMax, ceil1(reliefFor(0))), tier: 'trim', severity: 5 };
    if (plan) out.push(plan);
  }
  return out;
}

export type PackVariant = 'bound' | 'singles' | 'mixed';
/** What the option asks of the job, worst first wins: 0 nothing … 3 trim to trim. */
export type PackClass = 0 | 1 | 2 | 3;

export interface PackingOption {
  device: PrintDevice;
  paper: PaperSize;
  variant: PackVariant;
  orientation: 'portrait' | 'landscape';
  cols: number;
  rows: number;
  productions: number;
  pages: number;
  waste: number;
  /** Production trim size (no bleed), before orientation. */
  prodW: number;
  prodH: number;
  x: AxisPlan;
  y: AxisPlan;
  /** White (mm) the page must carry on its side edges (fore-edge for a pair or
   *  spread, both sides for a single) and at head and foot. 0 = no condition. */
  need: { side: number; headFoot: number };
  cls: PackClass;
  /** Cut-mark allowance this option was counted with (≤ the job's). */
  cutMarks: number;
  /** Perfect binding laid out as single pages instead of pairs. */
  singles: boolean;
  mixed?: MixedImpositionResult;
  /** Mixed only: the bleed per side the layout was counted with, when it is
   *  less than the job's (the file is cropped to it, edges butt at 2 × this). */
  mixedBleed?: number;
  /** Printable length per sheet axis with no relief — for showing the sum. */
  printable?: { x: number; y: number };
}

export interface AdvisorInput {
  pdf: PdfInfo;
  bleed: number;
  cutMarks: number;
  binding: BindingType;
  devices: PrintDevice[];
  papers: PaperSize[];
}

const classOf = (x: AxisPlan, y: AxisPlan, fewerMarks: boolean): PackClass => {
  if (x.tier === 'trim' || y.tier === 'trim') return 3;
  if (x.relief > 0 || y.relief > 0) return 2;
  if (x.tier === 'narrow' || y.tier === 'narrow' || fewerMarks) return 1;
  return 0;
};

const edgeNeed = (a: AxisPlan, bleed: number) => Math.max(
  a.tier === 'trim' ? MIN_WHITE_TRIM_MM : 0,
  a.relief > 0 ? Math.max(0, ceil1(a.relief - bleed + RELIEF_SAFETY_MM)) : 0,
);

const FULL = (n: number, bleed: number): AxisPlan => ({ n, gap: 2 * bleed, relief: 0, tier: 'full', severity: 0 });

/** Every option on every device × sheet, unfiltered. */
export function allPackingOptions(inp: AdvisorInput): PackingOption[] {
  const { pdf, bleed, cutMarks, binding } = inp;
  const b = Math.max(0, bleed);
  const bound = calcRealDimensions(pdf, 0, binding); // production TRIM size
  const variants: { v: PackVariant; w: number; h: number; ppp: number }[] = [
    { v: 'bound', w: bound.wr, h: bound.hr, ppp: pagesPerProduction(binding) },
  ];
  if (binding === 'perfect') variants.push({ v: 'singles', w: pdf.width, h: pdf.height, ppp: 1 });

  // Smaller cut marks are a settings change, not a file condition: tried down
  // to 0 in whole millimetres, like the old optimisation tips (which this list
  // replaces).
  const cutLevels = [cutMarks];
  for (let c = Math.ceil(cutMarks) - 1; c >= 0; c--) if (c < cutMarks) cutLevels.push(c);

  const out: PackingOption[] = [];
  for (const device of inp.devices) {
    const sheets = inp.papers.filter(p => p.deviceId === device.id);
    const digital = device.kind !== 'offset' && getGutter(device) === 0;
    for (const paper of sheets) {
      const area = paper.width * paper.height;
      for (const cm of cutLevels) for (const { v, w, h, ppp } of variants) {
        const singles = v === 'singles';
        const push = (o: Omit<PackingOption, 'need' | 'cls' | 'device' | 'paper' | 'variant' | 'prodW' | 'prodH' | 'cutMarks' | 'singles'>, variant: PackVariant = v) => {
          const nx = edgeNeed(o.x, b), ny = edgeNeed(o.y, b);
          // Sheet X is the short side. Portrait: X meets the production's
          // left/right edges (the page sides); landscape turns them 90°.
          const need = o.orientation === 'portrait' ? { side: nx, headFoot: ny } : { side: ny, headFoot: nx };
          out.push({ ...o, device, paper, variant, prodW: w, prodH: h, need, cutMarks: cm, singles,
            cls: classOf(o.x, o.y, cm < cutMarks) });
        };

        if (!digital) {
          // Offset keeps its own rules (powers of two when folded, gripper, gutter).
          for (const r of calcImposition(w + 2 * b, h + 2 * b, device, paper, cm, undefined, undefined, isFlatWork(binding))) {
            push({ orientation: r.orientation, cols: r.cols, rows: r.rows, productions: r.totalPagesPerSheet,
              pages: r.totalPagesPerSheet * ppp, waste: r.waste, x: FULL(r.cols, b), y: FULL(r.rows, b) });
          }
          continue;
        }

        const sw = Math.min(paper.width, paper.height);
        const lw = Math.max(paper.width, paper.height);
        const P0x = sw - 2 * getEffectiveShortMargin(device, sw) - 2 * cm;
        const P0y = lw - getLongAxisMargin(device) - 2 * cm;
        const rMax = maxMarginRelief(device, paper);
        for (const orientation of ['portrait', 'landscape'] as const) {
          const [tx, ty] = orientation === 'portrait' ? [w, h] : [h, w];
          const xs = axisPlans(P0x, rMax.short, tx, b, true);
          const ys = axisPlans(P0y, rMax.long, ty, b, true);
          for (const x of xs) for (const y of ys) {
            const usedW = x.n * tx + (x.n - 1) * x.gap + 2 * b;
            const usedH = y.n * ty + (y.n - 1) * y.gap + 2 * b;
            const waste = Math.round(((area - usedW * usedH) / area) * 1000) / 10;
            push({ orientation, cols: x.n, rows: y.n, productions: x.n * y.n, pages: x.n * y.n * ppp, waste, x, y,
              printable: { x: P0x, y: P0y } });
          }
        }
        // Mixed orientation, always tried — butted, no margin. Full bleed first,
        // then less bleed in whole millimetres down to MIN_CUT_BLEED_MM (dk,
        // 2026-12-07: 205 × 295 fits 5 mixed on an Indigo 530 sheet at 2 mm
        // bleed and no crop marks, 4 otherwise — the app should find that).
        const bleeds = [b];
        for (let bb = Math.ceil(b) - 1; bb >= MIN_CUT_BLEED_MM; bb--) if (bb < b) bleeds.push(bb);
        for (const bb of bleeds) {
          const m = calcMixedImposition(w + 2 * bb, h + 2 * bb, device, paper, cm);
          if (!m) continue;
          const ax: AxisPlan = bb < b ? { n: 0, gap: 2 * bb, relief: 0, tier: 'narrow', severity: 3 } : FULL(0, b);
          push({ orientation: m.zoneA.orientation, cols: 0, rows: 0, productions: m.totalPagesPerSheet,
            pages: m.totalPagesPerSheet * ppp, waste: m.waste, x: ax, y: ax, mixed: m,
            ...(bb < b ? { mixedBleed: bb } : {}) },
            v === 'bound' ? 'mixed' : 'singles');
        }
      }
    }
  }
  return out;
}

export interface AdvisorOption extends PackingOption {
  /** What this same device × sheet does with full bleed and no conditions. */
  sheetBaseline: number;
  /** Other devices where the very same sheet gives the very same layout
   *  (the three Ricohs share their stock) — listed once, not three times. */
  alsoOn: string[];
}

export interface AdvisorResult {
  /** The best the job does with no conditions at all, as bound, on any sheet. */
  baseline: PackingOption | null;
  /** Options that beat THEIR OWN sheet's full-bleed layout, most pages first.
   *  Per sheet, because a B1 sheet always carries more than an SRA3 one: judged
   *  against the global best, a real 2 → 4 gain on SRA3 would never show. */
  better: AdvisorOption[];
}

// More bleed before bigger crop marks: a guillotine can be programmed without
// marks, a page trimmed on 1 mm of bleed shows white (dk: "bleed 2, no marks").
const simpler = (a: PackingOption, b: PackingOption) =>
  a.cls - b.cls || (a.variant === 'bound' ? 0 : 1) - (b.variant === 'bound' ? 0 : 1) ||
  (b.mixedBleed ?? Infinity) - (a.mixedBleed ?? Infinity) ||
  b.cutMarks - a.cutMarks || a.waste - b.waste;

const bestOf = (xs: PackingOption[]) => xs.reduce<PackingOption | null>((best, o) =>
  !best || o.pages > best.pages || (o.pages === best.pages && o.waste < best.waste) ? o : best, null);

export function adviseImposition(inp: AdvisorInput, limit = 8): AdvisorResult {
  const all = allPackingOptions(inp);
  // Singles are part of the ordinary calculation for perfect binding (dk,
  // 2026-10-02: "it should always consider singles"), so they set the
  // baseline too — the list only shows what goes beyond that.
  const isStandard = (o: PackingOption) => o.cls === 0 && !o.mixed && (o.variant === 'bound' || o.singles) && o.cutMarks === inp.cutMarks;
  const baseline = bestOf(all.filter(isStandard));

  const bySheet = new Map<string, PackingOption[]>();
  for (const o of all) {
    const k = `${o.device.id}|${o.paper.id}`;
    (bySheet.get(k) ?? bySheet.set(k, []).get(k)!).push(o);
  }

  const better: AdvisorOption[] = [];
  for (const opts of bySheet.values()) {
    const floor = bestOf(opts.filter(isStandard))?.pages ?? 0;
    // For each page count, the simplest option that reaches it …
    const byPages = new Map<number, PackingOption>();
    for (const o of opts) {
      if (o.pages <= floor) continue;
      const cur = byPages.get(o.pages);
      if (!cur || simpler(o, cur) < 0) byPages.set(o.pages, o);
    }
    // … then, most pages first, each further option must ask LESS than every
    // one kept above it: fewer pages for the same conditions is not an option.
    const kept: PackingOption[] = [];
    for (const o of [...byPages.values()].sort((a, b) => b.pages - a.pages)) {
      if (!kept.some(k => simpler(k, o) <= 0)) kept.push(o);
    }
    better.push(...kept.map(o => ({ ...o, sheetBaseline: floor, alsoOn: [] as string[] })));
  }
  // Across sheets of the SAME device: an option is not worth listing when a
  // sheet no more than 10 % bigger reaches as many pages asking no more.
  // 640 × 437 trim to trim is noise next to 640 × 460 with a narrower gap.
  const area = (o: PackingOption) => o.paper.width * o.paper.height;
  const dominates = (a: AdvisorOption, b: AdvisorOption) =>
    a !== b && a.device.id === b.device.id && a.pages >= b.pages && a.cls <= b.cls &&
    a.cutMarks >= b.cutMarks && area(a) <= area(b) * 1.1 &&
    (a.pages > b.pages || a.cls < b.cls || a.cutMarks > b.cutMarks || area(a) < area(b) ||
      (area(a) === area(b) && a.waste < b.waste));
  const survivors = better.filter(o => !better.some(k => dominates(k, o)));
  better.length = 0;
  const same = new Map<string, AdvisorOption>();
  for (const o of survivors) {
    const k = [o.paper.width, o.paper.height, o.variant, o.orientation, o.cols, o.rows, o.pages,
      o.sheetBaseline, o.cls, o.need.side, o.need.headFoot, o.x.gap, o.y.gap, o.x.relief, o.y.relief, o.cutMarks].join('|');
    const first = same.get(k);
    if (first) first.alsoOn.push(o.device.name);
    else { same.set(k, o); better.push(o); }
  }
  // Biggest gain first (pages won on that sheet), then the most pages, then the simplest.
  better.sort((a, b) =>
    (b.pages - b.sheetBaseline) - (a.pages - a.sheetBaseline) || b.pages - a.pages || simpler(a, b));
  return { baseline, better: better.slice(0, limit) };
}

// ─── Checking an option against a scanned PDF ─────────────────────────────

export type Verdict =
  | { status: 'none' }                       // asks nothing of the file
  | { status: 'unverified' }                 // no scan
  | { status: 'unknownBasis' }               // page box is neither trim nor trim+bleed
  | { status: 'confirmed' }
  | { status: 'fails'; offenders: number[] };

/** Fore-edge of a page: right on odd (recto), left on even (verso). */
const foreEdge = (p: { page: number; left: number; right: number }) => (p.page % 2 === 1 ? p.right : p.left);

export function verifyOption(o: PackingOption, scan: WhiteMarginScan | null): Verdict {
  if (o.need.side <= 0 && o.need.headFoot <= 0) return { status: 'none' };
  if (!scan) return { status: 'unverified' };
  if (scan.basis === 'unknown') return { status: 'unknownBasis' };
  // A single butts on both sides; a pair or spread only at its fore-edges.
  const bothSides = pagesPerProductionOf(o) === 1;
  const offenders = scan.pages
    .filter(p => !p.blank)
    .filter(p => {
      const side = bothSides ? Math.min(p.left, p.right) : foreEdge(p);
      const hf = Math.min(p.top, p.bottom);
      return side + 1e-6 < o.need.side || hf + 1e-6 < o.need.headFoot;
    })
    .map(p => p.page);
  return offenders.length ? { status: 'fails', offenders } : { status: 'confirmed' };
}

const pagesPerProductionOf = (o: PackingOption) => (o.productions > 0 ? o.pages / o.productions : 1);

// ─── "Use this": an option becomes settings ───────────────────────────────
//
// ImpoZilla's rule (its 💡 Suggestion → Apply): the suggestion is never a
// separate result. Applying it WRITES SETTINGS, and the ordinary calculation
// runs from those settings — so what is drawn, exported and checked is the
// same thing the main calc produced, and cannot drift from the advice.

export interface PackingChoice {
  deviceId: string;
  paperId: string;
  /** Signed gutters between production (bleed) boxes along the sheet's short
   *  and long side: trim gap − 2 × bleed. Absent on an axis = butted as usual. */
  gaps?: { short: number; long: number };
  relief?: { short: number; long: number };
  cutMarks: number;
  singles: boolean;
  mixed: boolean;
  /** What the advisor promised, for the round-trip check and the banner. */
  expectPages: number;
  cls: PackClass;
  need: { side: number; headFoot: number };
  /** Trim-to-trim gaps as the operator reads them (mm), for display. */
  trimGap: { short: number; long: number };
  /** Mixed only: bleed per side to impose with, when less than the job's. */
  mixedBleed?: number;
}

export function choiceFromOption(o: PackingOption, bleed: number): PackingChoice {
  const b = Math.max(0, bleed);
  const narrowed = !o.mixed && (o.x.gap !== 2 * b || o.y.gap !== 2 * b);
  const relieved = !o.mixed && (o.x.relief > 0 || o.y.relief > 0);
  return {
    deviceId: o.device.id,
    paperId: o.paper.id,
    gaps: narrowed ? { short: o.x.gap - 2 * b, long: o.y.gap - 2 * b } : undefined,
    relief: relieved ? { short: o.x.relief, long: o.y.relief } : undefined,
    cutMarks: o.cutMarks,
    singles: o.singles,
    mixed: !!o.mixed,
    expectPages: o.pages,
    cls: o.cls,
    need: o.need,
    trimGap: { short: o.x.gap, long: o.y.gap },
    ...(o.mixed && o.mixedBleed !== undefined ? { mixedBleed: o.mixedBleed } : {}),
  };
}

/**
 * The ordinary calculation, run under a choice: the same calcImposition the
 * main result uses, on the chosen device × sheet, with the chosen gaps,
 * margin and cut marks. Singles lay a perfect-bound book out page by page.
 */
export function calcWithChoice(
  pdf: PdfInfo, bleed: number, binding: BindingType, choice: PackingChoice,
  device: PrintDevice, paper: PaperSize,
) {
  const dims = calcRealDimensions(pdf, bleed, choice.singles ? 'free-bind' : binding);
  return calcImposition(dims.wr, dims.hr, device, paper, choice.cutMarks, choice.relief, choice.gaps, isFlatWork(binding));
}
