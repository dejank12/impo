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
  /** Clear distance from the sheet edge to this zone on the perpendicular axis. */
  edgeOther: number;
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

/** Even distribution along one axis. `gap` matches what `calcInterGaps` reports. */
function distribute(count: number, page: number, span: number, gutter: number) {
  const free = span - count * page - Math.max(0, count - 1) * gutter;
  if (count <= 1) {
    return { start: Math.max(0, free) / 2, step: page, gap: free, fits: free >= 0 };
  }
  const gap = gutter + free / (count - 1);
  // Negative slack cannot be drawn honestly — butt the productions instead of
  // letting them overlap outside the sheet.
  return { start: 0, step: free >= 0 ? page + gap : page, gap, fits: free >= 0 };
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
  const m = sheetMargins(device, sheetW);
  const gutter = getGutter(device);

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

  const h = distribute(cols, pageW, block.w, gutter);
  const v = distribute(rows, pageH, block.h, gutter);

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
    // Perpendicular axis: the zone spans the whole printable width, so its
    // productions are spread across it — flush to the cut-mark-inset bounds
    // with the leftover split evenly between them, a lone production centred.
    // Along the cut axis there is nothing to spread: the zone is allocated
    // exactly its content and the slack sits at the edges and in the cut gap.
    // (Mixed is digital-only, so there is no production gutter to honour.)
    const otherCount = cutAxis === 'x' ? zone.rows : zone.cols;
    const otherPage = cutAxis === 'x' ? e.pageH : e.pageW;
    const d = distribute(otherCount, otherPage, otherUsable - 2 * cutMarks, 0);
    const alongOther = otherStart + cutMarks + d.start;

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
      gapH: cutAxis === 'x' ? 0 : Math.max(0, d.gap),
      gapV: cutAxis === 'x' ? Math.max(0, d.gap) : 0,
      tight: !d.fits,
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
