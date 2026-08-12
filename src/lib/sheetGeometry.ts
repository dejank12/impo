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
  hr: number
): MixedSheetLayout {
  const { paper, device, zoneA, zoneB, splitDirection, splitPosition } = result;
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
  const startOther = cutAxis === 'x' ? m.top : m.left;

  const layoutZone = (
    zone: { cols: number; rows: number; orientation: 'portrait' | 'landscape' },
    isA: boolean
  ): MixedZoneLayout => {
    const pageW = zone.orientation === 'portrait' ? wr : hr;
    const pageH = zone.orientation === 'portrait' ? hr : wr;
    const totalW = zone.cols * pageW;
    const totalH = zone.rows * pageH;

    let originX: number;
    let originY: number;
    if (cutAxis === 'x') {
      originX = isA ? startCut : sheetCut - endCut - totalW;
      originY = startOther;
    } else {
      originY = isA ? startCut : sheetCut - endCut - totalH;
      originX = startOther;
    }

    const pages: Rect[] = [];
    for (let c = 0; c < zone.cols; c++) {
      for (let r = 0; r < zone.rows; r++) {
        pages.push({ x: originX + c * pageW, y: originY + r * pageH, w: pageW, h: pageH });
      }
    }
    return { pages, pageW, pageH, extent: cutAxis === 'x' ? totalW : totalH };
  };

  const a = layoutZone(zoneA, true);
  const b = layoutZone(zoneB, false);
  const printableCut = sheetCut - startCut - endCut;
  const slack = Math.max(0, printableCut - a.extent - b.extent);
  // Keep the reported split position when it is inside the two blocks; otherwise
  // fall back to the midpoint of the leftover space.
  const cutPos = splitPosition > startCut + a.extent && splitPosition < sheetCut - endCut - b.extent
    ? splitPosition
    : startCut + a.extent + slack / 2;

  return { sheetW, sheetH, usable, zoneA: a, zoneB: b, cutAxis, cutPos, slack };
}
