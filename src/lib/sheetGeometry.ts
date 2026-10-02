import { ImpositionResult, MixedImpositionResult, PrintDevice } from './types';
import { getEffectiveShortMargin, getGutter } from './calculations';

/**
 * Sheet layout geometry, in millimetres, shared by the on-screen SVG preview and
 * the exported PDF report so the two cannot drift apart.
 *
 * ## Why the sheet is always drawn portrait
 * `calcImposition` reasons about the sheet as `sw = min(w, h)` × `lw = max(w, h)`:
 * columns always run along the SHORT side, rows along the LONG side, and
 * `printableWidth`/`printableHeight` are derived that way. `orientation` on the
 * result describes the PAGE rotation, not the sheet. Drawing a 680 × 480 stock
 * as 680 wide while gridding a 480 × 680 sheet is what made productions spill
 * outside the sheet rectangle — so every renderer normalises to short-horizontal.
 *
 * ## Where productions sit
 * Same model `calcInterGaps` reports: the imposition block is the usable area
 * (sheet minus device margins) inset by one cut-mark allowance per outside edge;
 * productions sit flush against the block edges with the leftover split evenly
 * between them. A lone production is centred instead.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  /** Sheet as rendered: short side horizontal, long side vertical. */
  sheetW: number;
  sheetH: number;
  /** Area inside the device margins. */
  usable: Rect;
  /** `usable` inset by the cut-mark allowance — where productions may sit. */
  block: Rect;
  pages: Rect[];
  pageW: number;
  pageH: number;
  /** Inter-production gaps, identical to `calcInterGaps` for the same inputs. */
  gapH: number;
  gapV: number;
  /** True when the productions do not fit the block (negative slack). */
  overflow: boolean;
}

export interface MixedZoneLayout {
  pages: Rect[];
  pageW: number;
  pageH: number;
  /** Extent of the zone along the cut axis (mm). */
  extent: number;
  /** Absolute position of the zone's first production on the perpendicular axis. */
  edgeOther: number;
  /** The outer band on that axis — the clear gap at both ends (mm). */
  edgeOtherGap: number;
  /** Inter-production gaps actually drawn (mm). The axis the guillotine runs
   *  along is 0 — that zone is allocated exactly its content, and the slack
   *  lives at the sheet edges and in the cut gap instead. */
  gapH: number;
  gapV: number;
  /** The cut-mark allowance does not fit around this zone. */
  tight: boolean;
}

export interface MixedSheetLayout {
  sheetW: number;
  sheetH: number;
  usable: Rect;
  zoneA: MixedZoneLayout;
  zoneB: MixedZoneLayout;
  /** Axis the guillotine cut runs across. */
  cutAxis: 'x' | 'y';
  /** Cut position along `cutAxis`, mm from the sheet's top/left edge. */
  cutPos: number;
  /** Unused space left along the cut axis (mm). */
  slack: number;
  /** Clear distances along the cut axis, sheet edge → A → B → sheet edge (mm).
   *  These are what the operator measures on the press sheet. */
  edgeToA: number;
  betweenZones: number;
  bToEdge: number;
}

/** Per-edge device margins (mm), mapped onto the short-horizontal sheet. */
export function sheetMargins(device: PrintDevice, shortSide: number) {
  const side = getEffectiveShortMargin(device, shortSide);
  const asym =
    device.kind === 'offset' && device.gripperMargin != null && device.colorBarMargin != null;
  return {
    left: side,
    right: side,
    top: asym ? (device.gripperMargin as number) : device.longSideMargin,
    bottom: asym ? (device.colorBarMargin as number) : device.longSideMargin,
  };
}

/**
 * Symmetric distribution along one axis — ImpoZilla's rule (its layout.ts
 * `distribute`), v2.5. `gap` matches what `calcInterGaps` reports.
 *
 * - auto (the normal case): every production centred in its own equal band —
 *   N productions split the leftover into 2N units, ONE at each outer edge and
 *   TWO between neighbours. 2 × 2 singles on 705 × 520 used to sit in the four
 *   corners with 72 / 213 mm between them (dk: "we always try to impose
 *   symmetrically").
 * - fixed (a narrower gap from the options list): the gap stays exactly as
 *   chosen and the whole block is centred.
 */
function distribute(count: number, page: number, span: number, gutter: number, fixed = false) {
  const free = span - count * page - Math.max(0, count - 1) * gutter;
  if (count <= 1) {
    return { start: Math.max(0, free) / 2, step: page, gap: free, fits: free >= 0 };
  }
  // Negative slack cannot be drawn honestly — butt the productions instead of
  // letting them overlap outside the sheet.
  if (free < 0) return { start: 0, step: page, gap: gutter + free / (count - 1), fits: false };
  if (fixed) return { start: free / 2, step: page + gutter, gap: gutter, fits: true };
  const unit = free / (2 * count);
  const gap = gutter + 2 * unit;
  return { start: unit, step: page + gap, gap, fits: true };
}

/**
 * Banded distribution — how the shop lays out mixed orientation (dk's spec).
 *
 * `N` productions split the slack into **2N units**: each production is centred
 * in its own equal band, so both outer gaps are one unit and every gap between
 * two productions is two. For 2 productions over 180 mm of slack that is
 * 45 / 90 / 45; for 3 over 135 mm it is 22.5 / 45 / 45 / 22.5.
 *
 * It is the same rule the two zones already follow along the cut axis (2 zones
 * → slack ÷ 4), applied inside a zone as well.
 */
export function bandDistribute(count: number, page: number, span: number) {
  const free = span - count * page;
  if (free < 0 || count < 1) {
    return { edge: 0, step: page, gap: 0, fits: false };
  }
  const unit = free / (2 * count);
  return { edge: unit, step: page + 2 * unit, gap: 2 * unit, fits: true };
}

export function layoutSheet(
  result: ImpositionResult,
  wr: number,
  hr: number,
  cutMarks = 0
): SheetLayout {
  const { paper, device, cols, rows, orientation } = result;
  const sheetW = Math.min(paper.width, paper.height);
  const sheetH = Math.max(paper.width, paper.height);
  // A result packed into the machine margin was counted on a bigger printable
  // area; lay it out on that same area, or it reads as an overflow (it was
  // drawn red before v2.2).
  const m0 = sheetMargins(device, sheetW);
  const rel = result.relief ?? { short: 0, long: 0 };
  const m = { left: m0.left - rel.short, right: m0.right - rel.short, top: m0.top - rel.long, bottom: m0.bottom - rel.long };
  const gutterH = result.gutterH ?? getGutter(device);
  const gutterV = result.gutterV ?? getGutter(device);

  const usable: Rect = {
    x: m.left,
    y: m.top,
    w: sheetW - m.left - m.right,
    h: sheetH - m.top - m.bottom,
  };
  const block: Rect = {
    x: usable.x + cutMarks,
    y: usable.y + cutMarks,
    w: usable.w - 2 * cutMarks,
    h: usable.h - 2 * cutMarks,
  };

  const pageW = orientation === 'portrait' ? wr : hr;
  const pageH = orientation === 'portrait' ? hr : wr;

  const h = distribute(cols, pageW, block.w, gutterH, result.gutterH !== undefined);
  const v = distribute(rows, pageH, block.h, gutterV, result.gutterV !== undefined);

  const pages: Rect[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      pages.push({
        x: block.x + h.start + c * h.step,
        y: block.y + v.start + r * v.step,
        w: pageW,
        h: pageH,
      });
    }
  }

  return {
    sheetW,
    sheetH,
    usable,
    block,
    pages,
    pageW,
    pageH,
    gapH: h.gap,
    gapV: v.gap,
    overflow: !h.fits || !v.fits,
  };
}

export function layoutMixedSheet(
  result: MixedImpositionResult,
  wr: number,
  hr: number,
  cutMarks = 0
): MixedSheetLayout {
  const { paper, device, zoneA, zoneB, splitDirection } = result;
  const sheetW = Math.min(paper.width, paper.height);
  const sheetH = Math.max(paper.width, paper.height);
  const m = sheetMargins(device, sheetW);

  const usable: Rect = {
    x: m.left,
    y: m.top,
    w: sheetW - m.left - m.right,
    h: sheetH - m.top - m.bottom,
  };

  // 'horizontal' splits the long (vertical) axis; 'vertical' splits the short one.
  const cutAxis: 'x' | 'y' = splitDirection === 'horizontal' ? 'y' : 'x';
  const startCut = cutAxis === 'x' ? m.left : m.top;
  const endCut = cutAxis === 'x' ? m.right : m.bottom;
  const sheetCut = cutAxis === 'x' ? sheetW : sheetH;
  const extentOf = (zone: { cols: number; rows: number; orientation: 'portrait' | 'landscape' }) => {
    const pageW = zone.orientation === 'portrait' ? wr : hr;
    const pageH = zone.orientation === 'portrait' ? hr : wr;
    return {
      pageW,
      pageH,
      cut: cutAxis === 'x' ? zone.cols * pageW : zone.rows * pageH,
      other: cutAxis === 'x' ? zone.rows * pageH : zone.cols * pageW,
    };
  };

  const eA = extentOf(zoneA);
  const eB = extentOf(zoneB);
  const printableCut = sheetCut - startCut - endCut;
  const otherUsable = cutAxis === 'x' ? usable.h : usable.w;
  const otherStart = cutAxis === 'x' ? usable.y : usable.x;

  // ImpoZilla's rule (its src/lib/mixed.ts): slack along the shared axis is
  // divided by FOUR — each zone is allocated `content + 2g` and centred inside
  // its allocation. The assembly therefore sits centred on the sheet with a 2g
  // gap in the middle, instead of the two blocks being jammed against opposite
  // margins with all the slack pooled between them.
  const g = Math.max(0, (printableCut - eA.cut - eB.cut) / 4);
  const slack = Math.max(0, printableCut - eA.cut - eB.cut);

  const layoutZone = (
    zone: { cols: number; rows: number; orientation: 'portrait' | 'landscape' },
    e: ReturnType<typeof extentOf>,
    alongCut: number
  ): MixedZoneLayout => {
    // Perpendicular axis: the zone spans the whole printable width, and its
    // productions are banded across it — outer gap g, inner gaps 2g. Along the
    // cut axis there is nothing to spread: the zone is allocated exactly its
    // content, and that slack already sits at the sheet edges and in the cut
    // gap. (Mixed is digital-only, so there is no production gutter to honour.)
    const otherCount = cutAxis === 'x' ? zone.rows : zone.cols;
    const otherPage = cutAxis === 'x' ? e.pageH : e.pageW;
    const d = bandDistribute(otherCount, otherPage, otherUsable);
    const alongOther = otherStart + d.edge;

    const originX = cutAxis === 'x' ? alongCut : alongOther;
    const originY = cutAxis === 'x' ? alongOther : alongCut;
    const stepX = cutAxis === 'x' ? e.pageW : d.step;
    const stepY = cutAxis === 'x' ? d.step : e.pageH;

    const pages: Rect[] = [];
    for (let c = 0; c < zone.cols; c++) {
      for (let r = 0; r < zone.rows; r++) {
        pages.push({ x: originX + c * stepX, y: originY + r * stepY, w: e.pageW, h: e.pageH });
      }
    }
    return {
      pages,
      pageW: e.pageW,
      pageH: e.pageH,
      extent: e.cut,
      edgeOther: alongOther,
      edgeOtherGap: d.edge,
      gapH: cutAxis === 'x' ? 0 : d.gap,
      gapV: cutAxis === 'x' ? d.gap : 0,
      // The outer band has to hold the cut-mark allowance.
      tight: !d.fits || d.edge < cutMarks,
    };
  };

  const a = layoutZone(zoneA, eA, startCut + g);
  const b = layoutZone(zoneB, eB, startCut + 3 * g + eA.cut);
  // Guillotine runs down the middle of the 2g gap between the allocations.
  const cutPos = startCut + eA.cut + 2 * g;

  return {
    sheetW,
    sheetH,
    usable,
    zoneA: a,
    zoneB: b,
    cutAxis,
    cutPos,
    slack,
    edgeToA: startCut + g,
    betweenZones: 2 * g,
    bToEdge: sheetCut - (startCut + 3 * g + eA.cut + eB.cut),
  };
}
