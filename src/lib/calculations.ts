import { BindingType, PdfInfo, PrintDevice, PaperSize, PaperType, ImpositionResult, MixedImpositionResult, SignatureSplit, CoverSettings, DeviceMode } from './types';

/** Returns the device with mode-specific margins overlaid onto the top-level
 *  shortSideMargin/longSideMargin when available. Offset devices and devices
 *  without a matching mode entry are returned unchanged. */
export function applyDeviceMode(device: PrintDevice, mode: DeviceMode): PrintDevice {
  if (device.kind === 'offset' || !device.modes) return device;
  const m = device.modes[mode];
  if (!m) return device;
  return { ...device, shortSideMargin: m.shortSideMargin, longSideMargin: m.longSideMargin };
}

/** Resolves the print mode to use for a device given the job-level mode. */
export function resolveDeviceMode(device: PrintDevice, jobMode: DeviceMode): DeviceMode {
  if (device.modes?.[jobMode]) return jobMode;
  return device.defaultMode ?? 'duplex';
}

/**
 * Perfect binding is imposed in PAIRS: two pages side by side, one turned 180°,
 * spine edge facing spine edge with 2 mm of bleed each — 4 mm trim-to-trim.
 * That is ImpoZilla's rule (`pairGapMm('perfect') = 4`, gutter bleed 2), and it
 * is fixed: the gutter bleed is clipped to 2 mm whatever the job's bleed is, so
 * a 5 mm bleed job still pairs at 4 mm.
 */
export const PERFECT_SPINE_GAP_MM = 4;

/** Pages carried by one production of this binding — a pair/spread holds 2. */
export function pagesPerProduction(binding: BindingType): number {
  switch (binding) {
    case 'perfect':
    case 'perfect-sawing':
    case 'hardcover':
    case 'saddle-stitch':
      return 2;
    case 'free-bind':
    case 'cut-flat':
    case 'spiral':
      return 1;
  }
}

/**
 * What one production looks like inside — what the preview has to draw.
 * `pair` is perfect binding's two pages spine-to-spine with the second turned
 * 180°; `spread` is a sheet that folds down the middle (saddle, sawing,
 * hardcover) so both pages read the same way up.
 */
export type CoverPart = 'flap' | 'back' | 'spine' | 'front';

export type ProductionShape =
  | { kind: 'single' }
  | { kind: 'pair'; gapMm: number }
  | { kind: 'spread' }
  /** A cover laid flat: its parts left to right (trim widths, mm), the
   *  margin around them (bleed, or the board margin of a case) and their
   *  height. Drawn as back | spine | front instead of one book page floating
   *  in the middle of the slot (dk, 2026-11-25). */
  | { kind: 'cover'; parts: { part: CoverPart; w: number }[]; outer: number; innerH: number };

export function productionShape(binding: BindingType): ProductionShape {
  switch (binding) {
    case 'perfect':
      return { kind: 'pair', gapMm: PERFECT_SPINE_GAP_MM };
    case 'perfect-sawing':
    case 'hardcover':
    case 'saddle-stitch':
      return { kind: 'spread' };
    case 'free-bind':
    case 'cut-flat':
    case 'spiral':
      return { kind: 'single' };
  }
}

export function calcRealDimensions(
  pdf: PdfInfo,
  bleed: number,
  binding: BindingType
): { wr: number; hr: number } {
  const { width: w, height: h } = pdf;
  switch (binding) {
    case 'perfect':
      // Pair: outer edges get the job's bleed, the spine gap is fixed.
      return { wr: 2 * w + PERFECT_SPINE_GAP_MM + 2 * bleed, hr: h + 2 * bleed };
    case 'free-bind':
    case 'cut-flat':
    case 'spiral':
      return { wr: w + 2 * bleed, hr: h + 2 * bleed };
    case 'perfect-sawing':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
    case 'hardcover':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
    case 'saddle-stitch':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
  }
}

/**
 * What one cover slot holds, part by part — the same arithmetic as
 * calcCoverDimensions, split up: the parts plus 2 × outer always add up to the
 * cover's wr (+ 2 × lamination), and innerH + 2 × outer to its hr. A
 * single-page cover (saddle, free, spiral) is just a page.
 */
export function coverShape(
  pdf: PdfInfo,
  bleed: number,
  binding: BindingType,
  spineThickness: number,
  settings?: CoverSettings,
  lamination = 0,
): ProductionShape {
  const { width: w, height: h } = pdf;
  const rt = spineThickness;
  const D = DEFAULT_COVER_SETTINGS;
  switch (binding) {
    case 'perfect': {
      const extra = settings?.perfect?.spineExtra ?? D.perfect.spineExtra;
      const flap = settings?.perfect?.flapsEnabled ? (settings.perfect.flapWidth ?? defaultFlapWidth(w)) : 0;
      const parts: { part: CoverPart; w: number }[] = [
        ...(flap ? [{ part: 'flap' as const, w: flap }] : []),
        { part: 'back', w }, { part: 'spine', w: rt + extra }, { part: 'front', w },
        ...(flap ? [{ part: 'flap' as const, w: flap }] : []),
      ];
      return { kind: 'cover', parts, outer: bleed + lamination, innerH: h };
    }
    case 'perfect-sawing': {
      const mult = settings?.perfectSawing?.spineMultiplier ?? D.perfectSawing.spineMultiplier;
      const extra = settings?.perfectSawing?.spineExtra ?? D.perfectSawing.spineExtra;
      return { kind: 'cover', parts: [{ part: 'back', w }, { part: 'spine', w: mult * rt + extra }, { part: 'front', w }], outer: bleed + lamination, innerH: h };
    }
    case 'hardcover': {
      const s = resolveHardcover(settings);
      const board = w + s.edgeInset + s.wrap;
      return {
        kind: 'cover',
        parts: [{ part: 'back', w: board }, { part: 'spine', w: rt * s.spineMultiplier + hardcoverSpineAllowance(settings) }, { part: 'front', w: board }],
        outer: s.boardMargin + lamination,
        innerH: h + s.heightExtra,
      };
    }
    default:
      return { kind: 'single' };
  }
}

export function calcSpineThickness(pages: number, paperThickness: number): number {
  return (pages / 2) * paperThickness;
}

/** Default cover/binding constants, mirroring the original hardcoded math. */
export const DEFAULT_COVER_SETTINGS = {
  perfect: { spineExtra: 1 },
  perfectSawing: { spineMultiplier: 1.15, spineExtra: 1 },
  hardcover: {
    edgeInset: -4,
    wrap: 10,
    spineMultiplier: 1.15,
    footExtra: 4,
    roundExtra: 5,
    spineType: 'flat',
    boardMargin: 20,
    heightExtra: 6,
  },
  spiral: { spiralAddition: 4 },
} as const;

/** Resolved hardcover cover settings, defaults filled in. */
export function resolveHardcover(settings?: CoverSettings) {
  return { ...DEFAULT_COVER_SETTINGS.hardcover, ...(settings?.hardcover ?? {}) };
}

/** Spine allowance for the selected hardcover spine type (mm).
 *  A rounded spine needs slightly more than a flat one. */
export function hardcoverSpineAllowance(settings?: CoverSettings): number {
  const s = resolveHardcover(settings);
  return s.spineType === 'round' ? s.roundExtra : s.footExtra;
}

/** Block-assembly spine multiplier. Sewn blocks (sawing, hardcover) are built from
 *  folded sets joined together, which swells the spine above the raw
 *  (pages/2 × paperThickness) figure; a milled perfect-bound block does not.
 *  This is a property of the BLOCK — the cover allowance is added separately. */
export function blockSpineMultiplier(binding: BindingType, settings?: CoverSettings): number {
  switch (binding) {
    case 'perfect-sawing':
      return settings?.perfectSawing?.spineMultiplier ?? DEFAULT_COVER_SETTINGS.perfectSawing.spineMultiplier;
    case 'hardcover':
      return resolveHardcover(settings).spineMultiplier;
    default:
      return 1;
  }
}

/** True block thickness handed to CoverLab: the raw block plus any sewing swell,
 *  WITHOUT a cover allowance — CoverLab adds its own allowance per cover type. */
export function coverLabBlockThickness(
  rawSpine: number,
  binding: BindingType,
  settings?: CoverSettings
): number {
  return blockSpineMultiplier(binding, settings) * rawSpine;
}

/** Default flap width for perfect-bind covers: 50% of book block width,
 *  rounded to the nearest 5 mm (e.g. 50, 55, 60, 65...). */
export function defaultFlapWidth(blockWidthMm: number): number {
  return Math.round((blockWidthMm * 0.5) / 5) * 5;
}

export function calcRecommendedSpiralDiameter(
  blockThickness: number,
  settings?: CoverSettings
): number {
  const add = settings?.spiral?.spiralAddition ?? DEFAULT_COVER_SETTINGS.spiral.spiralAddition;
  return blockThickness + add;
}

export function calcCoverDimensions(
  pdf: PdfInfo,
  bleed: number,
  binding: BindingType,
  spineThickness: number,
  settings?: CoverSettings
): { wr: number; hr: number } {
  const { width: w, height: h } = pdf;
  const rt = spineThickness;
  const D = DEFAULT_COVER_SETTINGS;
  switch (binding) {
    case 'perfect': {
      const extra = settings?.perfect?.spineExtra ?? D.perfect.spineExtra;
      const flapAdd = settings?.perfect?.flapsEnabled
        ? 2 * (settings.perfect.flapWidth ?? defaultFlapWidth(w))
        : 0;
      return { wr: 2 * w + rt + extra + 2 * bleed + flapAdd, hr: h + 2 * bleed };
    }
    case 'perfect-sawing': {
      const mult = settings?.perfectSawing?.spineMultiplier ?? D.perfectSawing.spineMultiplier;
      const extra = settings?.perfectSawing?.spineExtra ?? D.perfectSawing.spineExtra;
      return { wr: 2 * w + mult * rt + extra + 2 * bleed, hr: h + 2 * bleed };
    }
    case 'hardcover': {
      const s = resolveHardcover(settings);
      const allowance = hardcoverSpineAllowance(settings);
      return {
        wr: 2 * (w + s.edgeInset + s.wrap) + rt * s.spineMultiplier + allowance + 2 * s.boardMargin,
        hr: h + s.heightExtra + 2 * s.boardMargin,
      };
    }
    case 'saddle-stitch':
    case 'free-bind':
    case 'cut-flat':
    case 'spiral':
      return { wr: w + 2 * bleed, hr: h + 2 * bleed };
  }
}

function tryFit(
  wr: number,
  hr: number,
  printableW: number,
  printableH: number,
  orientation: 'portrait' | 'landscape'
): { cols: number; rows: number; usedW: number; usedH: number } {
  const pw = orientation === 'portrait' ? wr : hr;
  const ph = orientation === 'portrait' ? hr : wr;
  const cols = Math.floor(printableW / pw);
  const rows = Math.floor(printableH / ph);
  return { cols, rows, usedW: cols * pw, usedH: rows * ph };
}

/**
 * Millimetres the outer productions may cross into the press's non-printable
 * margin, per axis. A digital press's margin is an IMAGING limit, not a
 * transport one: if every page is white there, nothing is lost by hanging the
 * production over it. Earned only from a white-margin scan (see whiteMargins.ts),
 * and it costs the outer crop marks on those edges — the shop cuts to measure
 * there. Never applied to offset: the gripper really does hold the sheet.
 */
export interface MarginRelief {
  short: number;
  long: number;
}

export function getEffectiveShortMargin(device: PrintDevice, shortSide: number): number {
  if (device.maxPrintableWidth != null && device.minShortSideMargin != null) {
    return Math.max(device.minShortSideMargin, (shortSide - device.maxPrintableWidth) / 2);
  }
  return device.shortSideMargin;
}

/** Total margin reserved on the long-side axis (mm). For offset devices this is
 *  gripper + color bar (asymmetric); for digital it's 2 × longSideMargin. */
export function getLongAxisMargin(device: PrintDevice): number {
  if (device.kind === 'offset' && device.gripperMargin != null && device.colorBarMargin != null) {
    return device.gripperMargin + device.colorBarMargin;
  }
  return 2 * device.longSideMargin;
}

/** Inter-production gutter for offset; 0 for digital. */
export function getGutter(device: PrintDevice): number {
  return device.productionGutter ?? 0;
}

/** Gutter-aware n-up count: how many pages of size `page` fit in `usable` with
 *  `(n-1) × gutter` of internal spacing. Reduces to Math.floor(usable/page) when gutter = 0. */
function fitCount(usable: number, page: number, gutter: number): number {
  if (page <= 0) return 0;
  // 1e-9: an exact fit computed in floating point (e.g. 627.8 / 156.95) can
  // land a hair under the integer and lose a whole row. The packing advisor
  // allows the same tolerance; without it its promise and this count disagreed
  // (HP Indigo 750 x 520: 12 promised, 10 counted — caught by the round trip).
  if (gutter === 0) return Math.floor(usable / page + 1e-9);
  if (page + gutter <= 0) return 0;
  return Math.max(0, Math.floor((usable + gutter) / (page + gutter) + 1e-9));
}

/**
 * Work that is cut to size and never folded: slobodan povez, spirala and cut flat (dk,
 * 2026-12-29). The press then takes any grid that fits: 210 × 297 on 700 × 1000 is 3 × 3 = 9,
 * where the folding rule left 2 × 4 = 8. A cover is flat whatever the binding. Meki povez is
 * NOT here, singles included: ask by the JOB's binding, never by the layout's 'free-bind'.
 */
export const isFlatWork = (binding: BindingType): boolean =>
  binding === 'free-bind' || binding === 'spiral' || binding === 'cut-flat';

/** Largest power of two ≤ n (0 if n < 1). Used for folding-valid offset layouts. */
function floorPow2(n: number): number {
  if (n < 1) return 0;
  return 1 << Math.floor(Math.log2(n));
}

/** Offset-only validation: returns hard errors (job impossible) and soft warnings. */
export interface OffsetValidation {
  hardErrors: string[];
  warnings: string[];
}

export function validateOffsetJob(
  device: PrintDevice,
  paper: PaperSize,
  paperType?: PaperType,
): OffsetValidation {
  const hardErrors: string[] = [];
  const warnings: string[] = [];
  if (device.kind !== 'offset') return { hardErrors, warnings };

  // Normalize: compare with short/long sides so orientation doesn't matter.
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);
  const maxS = device.maxSheetWidth != null && device.maxSheetHeight != null
    ? Math.min(device.maxSheetWidth, device.maxSheetHeight) : Infinity;
  const maxL = device.maxSheetWidth != null && device.maxSheetHeight != null
    ? Math.max(device.maxSheetWidth, device.maxSheetHeight) : Infinity;
  const minS = device.minSheetWidth != null && device.minSheetHeight != null
    ? Math.min(device.minSheetWidth, device.minSheetHeight) : 0;
  const minL = device.minSheetWidth != null && device.minSheetHeight != null
    ? Math.max(device.minSheetWidth, device.minSheetHeight) : 0;

  if (sw > maxS || lw > maxL) {
    hardErrors.push(`Sheet ${paper.width}×${paper.height} mm exceeds press max ${maxS}×${maxL} mm`);
  }
  if (sw < minS || lw < minL) {
    warnings.push(`Sheet ${paper.width}×${paper.height} mm is below press min ${minS}×${minL} mm — gripper/transport risk`);
  }
  if (paperType && device.maxPaperThickness != null && paperType.thickness > device.maxPaperThickness) {
    warnings.push(`Paper ${paperType.name} is ${paperType.thickness.toFixed(2)} mm — over press limit ${device.maxPaperThickness} mm`);
  }
  return { hardErrors, warnings };
}

/** "To reach the next power-of-two layout, change bleed by Δb or cut-marks by Δc." */
export interface NextPow2Tip {
  from: number;            // current pages-per-sheet
  to: number;              // next power-of-two pages-per-sheet
  deltaBleed: number;      // mm to subtract from bleed (≤ 0)
  deltaCutMarks: number;   // mm to subtract from cut marks (≤ 0)
}

/**
 * Search small reductions of bleed/cut-marks that would unlock a higher
 * power-of-two layout on an offset device. `dimsAt(bleed)` recomputes the real
 * block dimensions for a given bleed (since binding may add per-bleed material).
 */
export function suggestNextPow2(
  device: PrintDevice,
  paper: PaperSize,
  dimsAt: (bleed: number) => { wr: number; hr: number },
  bleed: number,
  cutMarks: number,
  currentPages: number,
): NextPow2Tip | null {
  if (device.kind !== 'offset' || currentPages < 1) return null;
  const target = (1 << Math.floor(Math.log2(currentPages))) * 2; // next pow2 strictly above
  // Try reductions: bleed 0..bleed mm, cut marks 0..cutMarks mm
  let best: NextPow2Tip | null = null;
  for (let db = 0; db <= bleed; db += 0.5) {
    for (let dc = 0; dc <= cutMarks; dc += 0.5) {
      if (db === 0 && dc === 0) continue;
      const { wr, hr } = dimsAt(Math.max(0, bleed - db));
      const res = calcImposition(wr, hr, device, paper, Math.max(0, cutMarks - dc));
      const top = res[0]?.totalPagesPerSheet ?? 0;
      if (top >= target) {
        if (!best || (db + dc) < (Math.abs(best.deltaBleed) + Math.abs(best.deltaCutMarks))) {
          best = { from: currentPages, to: top, deltaBleed: -db, deltaCutMarks: -dc };
        }
      }
    }
  }
  return best;
}

/**
 * Compute inter-production gaps for a single-orientation imposition.
 * Returns the free space remaining after fitting cols×rows productions
 * (with cut-mark allowance in the gaps), divided across the inter-production gaps.
 *
 *  Cut-mark allowance is reserved on the two outer edges of the imposition
 *  block (one allowance per outside edge), not between pages:
 *
 *  free_h = usable_w - cols*pageW - 2*cutMarks
 *  gap_h  = cols > 1 ? free_h / (cols - 1) : free_h
 *  (same for vertical)
 */
export function calcInterGaps(
  result: ImpositionResult,
  wr: number,
  hr: number,
  cutMarks: number
): { gapH: number; gapV: number; freeH: number; freeV: number } {
  const { paper, device, cols, rows, orientation } = result;
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);
  const effectiveShortMargin = getEffectiveShortMargin(device, sw);
  const rel = result.relief ?? { short: 0, long: 0 };
  const usableW = sw - 2 * (effectiveShortMargin - rel.short);
  const usableH = lw - (getLongAxisMargin(device) - 2 * rel.long);
  const gutterH = result.gutterH ?? getGutter(device);
  const gutterV = result.gutterV ?? getGutter(device);

  const pageW = orientation === 'portrait' ? wr : hr;
  const pageH = orientation === 'portrait' ? hr : wr;

  // Subtract gutter space that is "spoken for" between productions.
  const freeH = usableW - cols * pageW - 2 * cutMarks - Math.max(0, cols - 1) * gutterH;
  const freeV = usableH - rows * pageH - 2 * cutMarks - Math.max(0, rows - 1) * gutterV;

  // Reported gap — the same symmetric rule the drawing uses (sheetGeometry
  // `distribute`, ImpoZilla's): a chosen gutter stays as chosen; otherwise
  // the leftover splits into 2N units, two of them between each pair.
  const auto = (n: number, g: number, free: number, fixed: boolean) =>
    n <= 1 ? free : free < 0 ? g + free / (n - 1) : fixed ? g : g + free / n;
  const gapH = auto(cols, gutterH, freeH, result.gutterH !== undefined);
  const gapV = auto(rows, gutterV, freeV, result.gutterV !== undefined);

  return { gapH, gapV, freeH, freeV };
}

/**
 * Inter-production gaps for a mixed-orientation imposition, computed per zone.
 * Each zone is bounded by the split position on one axis and the full sheet on the other.
 */
export function calcMixedInterGaps(
  result: MixedImpositionResult,
  wr: number,
  hr: number,
  cutMarks: number
): {
  zoneA: { gapH: number; gapV: number };
  zoneB: { gapH: number; gapV: number };
} {
  const { paper, device, splitDirection, splitPosition, zoneA, zoneB } = result;
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);
  const effectiveShortMargin = getEffectiveShortMargin(device, sw);
  const usableW = sw - 2 * effectiveShortMargin;
  const usableH = lw - getLongAxisMargin(device);

  const zoneGap = (
    zone: { cols: number; rows: number; orientation: 'portrait' | 'landscape' },
    boundW: number,
    boundH: number,
    outerCutH: number, // cut-mark allowance along the horizontal axis (0/1/2 × cutMarks)
    outerCutV: number  // cut-mark allowance along the vertical axis
  ) => {
    const pageW = zone.orientation === 'portrait' ? wr : hr;
    const pageH = zone.orientation === 'portrait' ? hr : wr;
    const freeH = boundW - zone.cols * pageW - outerCutH;
    const freeV = boundH - zone.rows * pageH - outerCutV;
    return {
      gapH: zone.cols > 1 ? freeH / (zone.cols - 1) : freeH,
      gapV: zone.rows > 1 ? freeV / (zone.rows - 1) : freeV,
    };
  };

  if (splitDirection === 'horizontal') {
    // zoneA on top of zoneB; split at vertical pixel `splitPosition` on the long side.
    // Horizontal axis: both zones bounded by sheet edges on both sides → 2·cutMarks.
    // Vertical axis: each zone has one outside edge (sheet) and one split edge → 1·cutMarks.
    return {
      zoneA: zoneGap(zoneA, usableW, splitPosition - device.longSideMargin, 2 * cutMarks, cutMarks),
      zoneB: zoneGap(zoneB, usableW, lw - splitPosition - device.longSideMargin, 2 * cutMarks, cutMarks),
    };
  } else {
    // zoneA on left of zoneB; split at horizontal pixel `splitPosition` on the short side.
    // Vertical axis: bounded by sheet edges on both sides → 2·cutMarks.
    // Horizontal axis: one outside edge (sheet) and one split edge → 1·cutMarks.
    return {
      zoneA: zoneGap(zoneA, splitPosition - effectiveShortMargin, usableH, cutMarks, 2 * cutMarks),
      zoneB: zoneGap(zoneB, sw - splitPosition - effectiveShortMargin, usableH, cutMarks, 2 * cutMarks),
    };
  }
}

export function calcImposition(
  wr: number,
  hr: number,
  device: PrintDevice,
  paper: PaperSize,
  cutMarks: number,
  relief?: MarginRelief,
  /** Signed gutters between production boxes (short axis, long axis) - see
   *  ImpositionResult.gutterH. Digital only; offset keeps its own gutter. */
  gaps?: { short: number; long: number },
  /** Cut, not folded (`isFlatWork`, or a cover): offset may use any grid, 1-up included. */
  flat = false
): ImpositionResult[] {
  // Offset hard limits — reject sheets that exceed press max.
  if (device.kind === 'offset') {
    const { hardErrors } = validateOffsetJob(device, paper);
    if (hardErrors.length > 0) return [];
  }
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);

  const effectiveShortMargin = getEffectiveShortMargin(device, sw);
  // Relief lets the outer productions hang over the machine margin — one
  // allowance per outside edge. Offset keeps its gripper, always.
  const r = device.kind === 'offset' ? { short: 0, long: 0 } : (relief ?? { short: 0, long: 0 });
  const shortSlack = Math.min(r.short, effectiveShortMargin);
  const longSlack = Math.min(r.long, getLongAxisMargin(device) / 2);
  const printableW = sw - 2 * (effectiveShortMargin - shortSlack) - 2 * cutMarks;
  const printableH = lw - (getLongAxisMargin(device) - 2 * longSlack) - 2 * cutMarks;
  const isOffset = device.kind === 'offset';
  const folds = isOffset && !flat;
  const useGaps = !isOffset && gaps != null;
  const gutterW = useGaps ? gaps!.short : getGutter(device);
  const gutterL = useGaps ? gaps!.long : getGutter(device);

  if (printableW <= 0 || printableH <= 0) return [];

  const results: ImpositionResult[] = [];
  // Carried on the result so the drawing, the report and the export checks
  // lay the sheet out exactly as it was counted.
  const extras: Partial<ImpositionResult> = {
    ...(useGaps ? { gutterH: gutterW, gutterV: gutterL } : {}),
    ...(shortSlack > 0 || longSlack > 0 ? { relief: { short: shortSlack, long: longSlack } } : {}),
  };
  const span = (n: number, size: number, g: number) => n * size + Math.max(0, n - 1) * (useGaps ? g : 0);

  // Portrait: pages placed with wr along short side, hr along long side
  let colsP = fitCount(printableW, wr, gutterW);
  let rowsP = fitCount(printableH, hr, gutterL);
  if (folds) { colsP = floorPow2(colsP); rowsP = floorPow2(rowsP); }
  if (colsP > 0 && rowsP > 0 && (!folds || colsP * rowsP >= 2)) {
    const usedW = span(colsP, wr, gutterW);
    const usedH = span(rowsP, hr, gutterL);
    const waste = ((paper.width * paper.height - usedW * usedH) / (paper.width * paper.height)) * 100;
    results.push({
      device, paper, cols: colsP, rows: rowsP, orientation: 'portrait',
      waste: Math.round(waste * 10) / 10, totalPagesPerSheet: colsP * rowsP,
      usedWidth: usedW, usedHeight: usedH, printableWidth: printableW, printableHeight: printableH,
      ...extras,
    });
  }

  // Landscape: pages rotated 90° — hr along short side, wr along long side
  let colsL = fitCount(printableW, hr, gutterW);
  let rowsL = fitCount(printableH, wr, gutterL);
  if (folds) { colsL = floorPow2(colsL); rowsL = floorPow2(rowsL); }
  if (colsL > 0 && rowsL > 0 && (!folds || colsL * rowsL >= 2)) {
    const usedW = span(colsL, hr, gutterW);
    const usedH = span(rowsL, wr, gutterL);
    const waste = ((paper.width * paper.height - usedW * usedH) / (paper.width * paper.height)) * 100;
    results.push({
      device, paper, cols: colsL, rows: rowsL, orientation: 'landscape',
      waste: Math.round(waste * 10) / 10, totalPagesPerSheet: colsL * rowsL,
      usedWidth: usedW, usedHeight: usedH, printableWidth: printableW, printableHeight: printableH,
      ...extras,
    });
  }

  return results;
}

/**
 * The most a device could ever give back on a given sheet: its whole margin.
 * Used to ask "what WOULD singles do if the pages turn out to be white at the
 * edges" before anyone has scanned anything — the answer is what makes the
 * scan worth running.
 */
export function maxMarginRelief(device: PrintDevice, paper: PaperSize): MarginRelief {
  if (device.kind === 'offset') return { short: 0, long: 0 }; // the gripper is real
  const sw = Math.min(paper.width, paper.height);
  return {
    short: getEffectiveShortMargin(device, sw),
    long: getLongAxisMargin(device) / 2,
  };
}

/** A perfect-bound job laid out as single pages instead of pairs. */
export interface SinglesAlternative {
  /** Did singles actually beat the pair, or is this just the answer to
   *  "what would singles do"? Silence is indistinguishable from a feature that
   *  does not exist, so the app reports the check either way. */
  better: boolean;
  result: ImpositionResult;
  /** True when this layout only exists because the outer productions were
   *  allowed into the machine margin — i.e. it is conditional on the pages
   *  being white at the edges. */
  needsMargin: boolean;
  /** The least margin this layout actually needs, and the white margin every
   *  page must therefore carry. Stated so the operator can check a PDF that is
   *  not loaded — or no PDF at all, when the job was typed in by hand. */
  reliefNeeded?: MarginRelief;
  whiteNeeded?: number;
  /** Settings this layout assumes, present only when they differ from the ones
   *  in force. Cut marks are a marks decision and swing freely; bleed is a
   *  print-safety one, so it is only ever trimmed by 1 mm here — deeper cuts
   *  belong to the optimisation tips, which own that trade. */
  bleedNeeded?: number;
  cutMarksNeeded?: number;
  /** Pages per sheet face — this is the comparison that matters, not productions. */
  pagesSingles: number;
  pagesPaired: number;
  /** Production size used for the singles layout (one page + bleed). */
  wr: number;
  hr: number;
}

/**
 * Perfect binding pairs two pages into one rigid production, so a strip of sheet
 * too narrow for another pair is wasted. The same pages laid out singly can
 * therefore fit MORE pages on the very same sheet — three singles where only one
 * pair fits. The shop gives up the shared spine gutter (every page needs its own
 * cut, and the spine takes the full bleed) in exchange for paper.
 *
 * Compared on the SAME device and sheet as the paired result, in PAGES: a pair
 * production carries two pages, a single carries one. Comparing productions —
 * or comparing across different sheet sizes — would be meaningless.
 * Returns null unless singles genuinely win.
 */
export function calcPerfectSinglesAlternative(
  pdf: PdfInfo,
  bleed: number,
  paired: ImpositionResult | null,
  cutMarks: number,
  relief?: MarginRelief
): SinglesAlternative | null {
  if (!paired) return null;
  const wr = pdf.width + 2 * bleed;
  const hr = pdf.height + 2 * bleed;
  // The same relief the paired result was computed under — otherwise singles
  // are measured on margins the job is no longer using and lose a comparison
  // they win. 170x240 on 750x530 is exactly that: 8 pages paired either way,
  // 9 as singles, but only once the machine margin is given back.
  const singles = calcImposition(wr, hr, paired.device, paired.paper, cutMarks, relief);
  if (singles.length === 0) return null;

  const best = singles.reduce((a, b) =>
    b.totalPagesPerSheet > a.totalPagesPerSheet ||
    (b.totalPagesPerSheet === a.totalPagesPerSheet && b.waste < a.waste) ? b : a
  );
  const pagesSingles = best.totalPagesPerSheet * pagesPerProduction('free-bind');
  const pagesPaired = paired.totalPagesPerSheet * pagesPerProduction('perfect');
  if (pagesSingles <= pagesPaired) return null;
  return { better: true, result: best, pagesSingles, pagesPaired, wr, hr, needsMargin: false };
}

export function calcMixedImposition(
  wr: number,
  hr: number,
  device: PrintDevice,
  paper: PaperSize,
  cutMarks: number,
  flat = false
): MixedImpositionResult | null {
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);
  const effectiveShortMargin = getEffectiveShortMargin(device, sw);
  const printableW = sw - 2 * effectiveShortMargin - 2 * cutMarks;
  const printableH = lw - getLongAxisMargin(device) - 2 * cutMarks;

  if (printableW <= 0 || printableH <= 0) return null;

  // Get best single-orientation count
  const singleResults = calcImposition(wr, hr, device, paper, cutMarks, undefined, undefined, flat);
  const bestSingle = singleResults.length > 0
    ? Math.max(...singleResults.map(r => r.totalPagesPerSheet))
    : 0;

  let best: MixedImpositionResult | null = null;

  const tryCandidate = (
    dir: 'horizontal' | 'vertical',
    splitPos: number,
    zoneA: { cols: number; rows: number; orientation: 'portrait' | 'landscape' },
    zoneB: { cols: number; rows: number; orientation: 'portrait' | 'landscape' }
  ) => {
    const total = zoneA.cols * zoneA.rows + zoneB.cols * zoneB.rows;
    if (total <= bestSingle) return;
    if (zoneA.cols * zoneA.rows === 0 || zoneB.cols * zoneB.rows === 0) return;

    const usedA_W = zoneA.orientation === 'portrait' ? zoneA.cols * wr : zoneA.cols * hr;
    const usedA_H = zoneA.orientation === 'portrait' ? zoneA.rows * hr : zoneA.rows * wr;
    const usedB_W = zoneB.orientation === 'portrait' ? zoneB.cols * wr : zoneB.cols * hr;
    const usedB_H = zoneB.orientation === 'portrait' ? zoneB.rows * hr : zoneB.rows * wr;
    const usedArea = usedA_W * usedA_H + usedB_W * usedB_H;
    const waste = Math.round(((paper.width * paper.height - usedArea) / (paper.width * paper.height)) * 1000) / 10;

    if (!best || total > best.totalPagesPerSheet || (total === best.totalPagesPerSheet && waste < best.waste)) {
      best = {
        device, paper, splitDirection: dir, splitPosition: splitPos,
        zoneA, zoneB, totalPagesPerSheet: total, waste,
        printableWidth: printableW, printableHeight: printableH,
      };
    }
  };

  // Horizontal splits: zone A on top, zone B on bottom
  // Try portrait on top + landscape on bottom, and vice versa
  for (const [topOri, botOri] of [['portrait', 'landscape'], ['landscape', 'portrait']] as const) {
    const topPageW = topOri === 'portrait' ? wr : hr;
    const topPageH = topOri === 'portrait' ? hr : wr;
    const botPageW = botOri === 'portrait' ? wr : hr;
    const botPageH = botOri === 'portrait' ? hr : wr;

    const topCols = Math.floor(printableW / topPageW);
    const botCols = Math.floor(printableW / botPageW);
    if (topCols === 0 || botCols === 0) continue;

    const maxTopRows = Math.floor(printableH / topPageH);
    for (let topRows = 1; topRows <= maxTopRows; topRows++) {
      const remaining = printableH - topRows * topPageH;
      const botRows = Math.floor(remaining / botPageH);
      if (botRows === 0) continue;
      tryCandidate('horizontal', topRows * topPageH,
        { cols: topCols, rows: topRows, orientation: topOri },
        { cols: botCols, rows: botRows, orientation: botOri }
      );
    }
  }

  // Vertical splits: zone A on left, zone B on right
  for (const [leftOri, rightOri] of [['portrait', 'landscape'], ['landscape', 'portrait']] as const) {
    const leftPageW = leftOri === 'portrait' ? wr : hr;
    const leftPageH = leftOri === 'portrait' ? hr : wr;
    const rightPageW = rightOri === 'portrait' ? wr : hr;
    const rightPageH = rightOri === 'portrait' ? hr : wr;

    const leftRows = Math.floor(printableH / leftPageH);
    const rightRows = Math.floor(printableH / rightPageH);
    if (leftRows === 0 || rightRows === 0) continue;

    const maxLeftCols = Math.floor(printableW / leftPageW);
    for (let leftCols = 1; leftCols <= maxLeftCols; leftCols++) {
      const remaining = printableW - leftCols * leftPageW;
      const rightCols = Math.floor(remaining / rightPageW);
      if (rightCols === 0) continue;
      tryCandidate('vertical', leftCols * leftPageW,
        { cols: leftCols, rows: leftRows, orientation: leftOri },
        { cols: rightCols, rows: rightRows, orientation: rightOri }
      );
    }
  }

  return best;
}

export type SuggestionKind = 'bleed' | 'cutMarks' | 'both';

export interface OptimizationSuggestion {
  kind: SuggestionKind;
  bleedDelta: number;    // negative mm reduction
  cutMarksDelta: number; // negative mm reduction
  pagesPerSheet: number;
  waste: number;
  paperName: string;
  deviceName: string;
  layout: 'single' | 'mixed';
}

export function calcOptimizationSuggestions(
  pdf: PdfInfo,
  bleed: number,
  cutMarks: number,
  binding: BindingType,
  devices: PrintDevice[],
  paperSizes: PaperSize[],
  currentBest: ImpositionResult | null,
  calcDims: (bleed: number) => { wr: number; hr: number },
  /** True for covers and other unfolded work. */
  flat = false
): OptimizationSuggestion[] {
  if (!currentBest) return [];
  const isOffset = currentBest.device.kind === 'offset';
  const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
  const suggestions: OptimizationSuggestion[] = [];
  const seen = new Set<string>();

  for (let bAdj = 0; bAdj >= -3; bAdj--) {
    for (let cAdj = 0; cAdj >= -3; cAdj--) {
      if (bAdj === 0 && cAdj === 0) continue;
      const newBleed = bleed + bAdj;
      const newCut = cutMarks + cAdj;
      if (newBleed < 0 || newCut < 0) continue;

      const dims = calcDims(newBleed);
      // Probe single-orientation across all device/paper combos
      const allResults: ImpositionResult[] = [];
      for (const dev of devices) {
        const devPapers = paperSizes.filter(p => p.deviceId === dev.id);
        for (const paper of devPapers) {
          let r = calcImposition(dims.wr, dims.hr, dev, paper, newCut, undefined, undefined, flat);
          if (isOffset && !flat) r = r.filter(x => isPow2(x.cols) && isPow2(x.rows));
          allResults.push(...r);
        }
      }
      const sortedSingle = getBestResults(allResults);
      const bestSingle = sortedSingle[0] || null;

      // Mixed orientation is not valid for offset (can't fold), so only probe for digital.
      let bestMixed: MixedImpositionResult | null = null;
      if (!isOffset) {
        for (const dev of devices) {
          const devPapers = paperSizes.filter(p => p.deviceId === dev.id);
          for (const paper of devPapers) {
            const mixed = calcMixedImposition(dims.wr, dims.hr, dev, paper, newCut);
            if (!mixed) continue;
            if (
              !bestMixed ||
              mixed.totalPagesPerSheet > bestMixed.totalPagesPerSheet ||
              (mixed.totalPagesPerSheet === bestMixed.totalPagesPerSheet && mixed.waste < bestMixed.waste)
            ) {
              bestMixed = mixed;
            }
          }
        }
      }

      // Build a unified candidate
      type Candidate = {
        layout: 'single' | 'mixed';
        totalPagesPerSheet: number;
        waste: number;
        paper: PaperSize;
        device: PrintDevice;
      };
      const candidates: Candidate[] = [];
      if (bestSingle) candidates.push({
        layout: 'single',
        totalPagesPerSheet: bestSingle.totalPagesPerSheet,
        waste: bestSingle.waste,
        paper: bestSingle.paper,
        device: bestSingle.device,
      });
      if (bestMixed) candidates.push({
        layout: 'mixed',
        totalPagesPerSheet: bestMixed.totalPagesPerSheet,
        waste: bestMixed.waste,
        paper: bestMixed.paper,
        device: bestMixed.device,
      });
      if (candidates.length === 0) continue;
      candidates.sort((a, b) => {
        if (b.totalPagesPerSheet !== a.totalPagesPerSheet) return b.totalPagesPerSheet - a.totalPagesPerSheet;
        return a.waste - b.waste;
      });
      const best = candidates[0];

      const morePages = best.totalPagesPerSheet > currentBest.totalPagesPerSheet;
      const samePagesLessWaste =
        best.totalPagesPerSheet === currentBest.totalPagesPerSheet &&
        best.waste < currentBest.waste - 0.1;
      if (!morePages && !samePagesLessWaste) continue;

      const kind: SuggestionKind = bAdj !== 0 && cAdj !== 0 ? 'both' : bAdj !== 0 ? 'bleed' : 'cutMarks';
      const key = `${best.layout}|${best.totalPagesPerSheet}|${best.waste}|${bAdj}|${cAdj}|${best.paper.id}|${best.device.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      suggestions.push({
        kind,
        bleedDelta: bAdj,
        cutMarksDelta: cAdj,
        pagesPerSheet: best.totalPagesPerSheet,
        waste: best.waste,
        paperName: `${best.paper.name} (${best.paper.width}×${best.paper.height})`,
        deviceName: best.device.name,
        layout: best.layout,
      });
    }
  }

  suggestions.sort((a, b) => {
    if (b.pagesPerSheet !== a.pagesPerSheet) return b.pagesPerSheet - a.pagesPerSheet;
    if (a.waste !== b.waste) return a.waste - b.waste;
    return (Math.abs(a.bleedDelta) + Math.abs(a.cutMarksDelta)) - (Math.abs(b.bleedDelta) + Math.abs(b.cutMarksDelta));
  });

  return suggestions.slice(0, 3);
}

/** Pages per sheet face — productions × pages each production carries. */
export const resultPages = (r: ImpositionResult) => r.totalPagesPerSheet * (r.pagesPerProduction ?? 1);

export function getBestResults(results: ImpositionResult[]): ImpositionResult[] {
  if (results.length === 0) return [];
  // Most PAGES per sheet first (pairs and singles can be mixed in one list),
  // then pairs over singles on a tie, then least waste.
  return [...results].sort((a, b) => {
    // Pieces cut from one big sheet count together (4 x 500 x 330 out of 1000 x 700).
    const d = resultPages(b) * (b.paper.cut?.pieces ?? 1) - resultPages(a) * (a.paper.cut?.pieces ?? 1);
    if (d !== 0) return d;
    if (!!a.singles !== !!b.singles) return a.singles ? 1 : -1;
    return a.waste - b.waste;
  });
}

/**
 * Sheets one run needs, two ways of filling the sheet (dk, 2026-12-24, v4.17):
 *  - collate: a sheet carries DIFFERENT pages — ⌈pages ÷ pages per sheet⌉ sheets a copy × copies.
 *  - rounds:  a sheet carries the SAME page on every place (cut and stack) — ⌈pages ÷ sides⌉
 *    sheets make `productions` complete sets, repeated ⌈copies ÷ productions⌉ times.
 *    dk's calendar: 13 pp one-sided, 10 up, 500 copies → 13 × 50 = 650, not 2 × 500 = 1000.
 * Which one is the BINDING's call (dk, same day): meki povez, spirala and slobodan povez are
 * cut and stacked, so they run in rounds — pairs included (100 pp, 4 pairs a face, two-sided,
 * 500 copies: 25 sheets give 4 books, 125 rounds = 3125, not 7 × 500 = 3500). On a digital
 * machine šivenje, tvrdi povez and klamovanje do the same with their 4-page spreads (dk,
 * 2026-12-30: 628 pp, 4 spreads a face = 157 sheets x 125, not 40 x 500). Offset counts per copy,
 * except flat work whose rounds need no more plate sets than the per-copy sheets do: a
 * one-leaf job 9 up is the same page nine times, 500 copies = 56 sheets, not 500 (v4.21).
 * Rounds are taken when they need no more sheets: on a tie the digital sheet still carries the
 * same pages on every place.
 */
export type Rounds = boolean | 'same-plates';
export const countsInRounds = (binding: BindingType, offset: boolean): Rounds =>
  offset ? (isFlatWork(binding) ? 'same-plates' : false) : true;
export interface RunSheets { sheets: number; method: 'collate' | 'rounds'; setSheets: number; repeats: number; }
export function runSheets(productions: number, ppp: number, pdfPages: number, runSize: number, sides: number, rounds: Rounds): RunSheets {
  const perSheet = productions * ppp * sides;
  if (!(perSheet > 0)) return { sheets: Infinity, method: 'collate', setSheets: 0, repeats: 0 };
  const perCopy = Math.ceil(pdfPages / perSheet);
  const collate: RunSheets = { sheets: perCopy * runSize, method: 'collate', setSheets: perCopy, repeats: runSize };
  if (!rounds) return collate;
  const setSheets = Math.ceil(pdfPages / (ppp * sides));
  if (rounds === 'same-plates' && setSheets > perCopy) return collate;
  const repeats = Math.ceil(runSize / productions);
  const tie = rounds === true && productions > 1 && setSheets * repeats === collate.sheets;
  return tie || setSheets * repeats < collate.sheets ? { sheets: setSheets * repeats, method: 'rounds', setSheets, repeats } : collate;
}

/** Whole sheets one run needs on this result (see `runSheets`). Without a binding the
 *  count is per copy. */
export function sheetsForRun(r: ImpositionResult, pdfPages: number, runSize: number, sides: number, binding?: BindingType): number {
  const rounds = binding ? countsInRounds(binding, r.device.kind === 'offset') : false;
  return runSheets(r.totalPagesPerSheet, r.pagesPerProduction ?? 1, pdfPages, runSize, sides, rounds).sheets;
}

/** Big sheets a run takes: the machine's sheets themselves, or fewer when they are pieces of one. */
export const bigSheets = (paper: PaperSize, sheets: number): number => Math.ceil(sheets / (paper.cut?.pieces ?? 1));

/** Waste of the sheet that is bought: for a cut piece, what the cutting leaves over counts too. */
export function wasteOfBigSheet(r: { paper: PaperSize; waste: number }): number {
  const { cut, width, height } = r.paper;
  if (!cut) return r.waste;
  const used = (1 - r.waste / 100) * width * height * cut.pieces;
  return Math.round((1 - used / (cut.width * cut.height)) * 1000) / 10;
}

/**
 * "Best" in Imposinator Easy (v3.2) = cheapest for THIS run: fewest sheets,
 * then pairs over singles, then least waste, then the smaller sheet. Ranking by
 * pages per sheet alone always crowned the biggest sheet — an 18-page book went
 * to the B1 offset press at 24.5 % waste while an Indigo sheet did the same 500
 * sheets at 10.2 %. Same rule as the compare table's "best" row.
 * With cut pieces (v4.30) the BIG sheets decide. Those within 2 % of the fewest count as equal and
 * the fewest sheets through the machine win: 9 small pieces saved 17 big sheets of 8,740 by
 * rounding alone and asked for three times the clicks.
 */
export function rankForRun(results: ImpositionResult[], pdfPages: number, runSize: number, sides: number, binding?: BindingType): ImpositionResult[] {
  const count = new Map(results.map(r => [r, sheetsForRun(r, pdfPages, runSize, sides, binding)]));
  const big = new Map(results.map(r => [r, bigSheets(r.paper, count.get(r)!)]));
  const enough = Math.min(...big.values()) * 1.02;
  const over = (r: ImpositionResult) => (big.get(r)! <= enough ? 0 : big.get(r)!);
  return [...results].sort((a, b) =>
    over(a) - over(b) ||
    count.get(a)! - count.get(b)! ||
    big.get(a)! - big.get(b)! ||
    // Mixed orientation is harder to cut: only when it really saves sheets (v4.31).
    (a.mixed ? 1 : 0) - (b.mixed ? 1 : 0) ||
    // dk's rule: at the same cost pairs win — shared spine gutter, cleaner cut.
    (a.singles ? 1 : 0) - (b.singles ? 1 : 0) ||
    wasteOfBigSheet(a) - wasteOfBigSheet(b) ||
    // Equal cuts: 700 x 330 before a 940 banner.
    (a.paper.cut && b.paper.cut ? Math.max(a.paper.width, a.paper.height) - Math.max(b.paper.width, b.paper.height) : 0) ||
    a.paper.width * a.paper.height - b.paper.width * b.paper.height);
}

/**
 * The sheet with some productions turned, as a candidate next to the plain grids (dk, 2026-12-31:
 * 96 pp of 170 x 240 on 700 x 500 takes 19,200 sheets mixed and 24,000 plain). Digital only:
 * offset sheets are folded. Nothing when turning does not add a production.
 */
export function mixedCandidate(wr: number, hr: number, device: PrintDevice, paper: PaperSize, cutMarks: number, ppp: number, singles: boolean): ImpositionResult[] {
  if (device.kind === 'offset' || getGutter(device) !== 0) return [];
  const m = calcMixedImposition(wr, hr, device, paper, cutMarks);
  return m ? [{
    device, paper, cols: m.totalPagesPerSheet, rows: 1, orientation: m.zoneA.orientation, waste: m.waste,
    totalPagesPerSheet: m.totalPagesPerSheet, usedWidth: 0, usedHeight: 0,
    printableWidth: m.printableWidth, printableHeight: m.printableHeight,
    pagesPerProduction: ppp, mixed: m, ...(singles ? { singles: true } : {}),
  }] : [];
}

/**
 * Paper decides the best layout; this is the one to show beside it when a little more paper saves
 * a lot of clicks: up to 10 % more big sheets, at least a quarter fewer through the machine
 * (dk, 2026-12-31). The app has no prices, so the operator chooses. `ranked` = rankForRun's order.
 */
export function fewerClicks(ranked: ImpositionResult[], pdfPages: number, runSize: number, sides: number, binding: BindingType):
{ result: ImpositionResult; moreBig: number; fewerPress: number } | null {
  const best = ranked[0];
  if (!best || best.device.kind === 'offset') return null;
  const press = (r: ImpositionResult) => sheetsForRun(r, pdfPages, runSize, sides, binding);
  const p0 = press(best), b0 = bigSheets(best.paper, p0);
  const found = ranked.filter(r => r.device.kind !== 'offset')
    .map(r => ({ r, p: press(r), b: bigSheets(r.paper, press(r)) }))
    .filter(x => x.b <= b0 * 1.1 && x.p <= p0 * 0.75)
    .sort((a, b) => a.p - b.p || a.b - b.b)[0];
  return found ? { result: found.r, moreBig: found.b - b0, fewerPress: p0 - found.p } : null;
}

/**
 * One layout per machine × sheet, the cheapest for this run (rankForRun's order). The
 * compare table used to pick by pages with pairs winning a tie, and so showed 1,000 sheets
 * for a sheet the strip quoted at 875: in rounds, 7 singles can beat 4 pairs at the same
 * pages per sheet (v4.18, found on Mars).
 */
export function bestPerSheet(results: ImpositionResult[], pdfPages: number, runSize: number, sides: number, binding: BindingType): ImpositionResult[] {
  const ppp = pagesPerProduction(binding);
  const tagged = results.map(r => (r.pagesPerProduction == null ? { ...r, pagesPerProduction: ppp } : r));
  const seen = new Set<string>();
  return rankForRun(tagged, pdfPages, runSize, sides, binding).filter(r => {
    const k = `${r.device.id}|${r.paper.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function calcSignatureSplit(
  pages: number,
  paperThickness: number,
  maxThickness: number = 2,
): SignatureSplit {
  const MAX_THICKNESS = maxThickness;
  const totalPages = Math.ceil(pages / 4) * 4;

  function getDefaultSetSize(p: number): number {
    if (p <= 250) return 16;
    if (p <= 500) return 24;
    return 32;
  }

  function calcThickness(pagesInSet: number): number {
    return (pagesInSet / 4) * 2 * paperThickness;
  }

  function trySplit(setSize: number): SignatureSplit | null {
    const thicknessSmall = calcThickness(setSize);
    const thicknessLarge = calcThickness(setSize + 4);

    if (thicknessLarge > MAX_THICKNESS) return null;

    const largeSize = setSize + 4;
    // Solve: setsA * setSize + setsB * largeSize = totalPages (integer solutions)
    const maxB = Math.floor(totalPages / largeSize);
    for (let setsB = 0; setsB <= maxB; setsB++) {
      const remaining = totalPages - setsB * largeSize;
      if (remaining >= 0 && remaining % setSize === 0) {
        const setsA = remaining / setSize;
        return {
          setsA,
          pagesA: setSize,
          setsB,
          pagesB: largeSize,
          thicknessA: thicknessSmall,
          thicknessB: thicknessLarge,
          totalPages,
          warning: null,
        };
      }
    }

    return null;
  }

  let setSize = getDefaultSetSize(totalPages);
  let result = trySplit(setSize);

  // Auto-reduce if thickness exceeded
  let adjusted = false;
  while (!result && setSize > 4) {
    setSize -= 4;
    adjusted = true;
    result = trySplit(setSize);
  }

  if (!result) {
    // Fallback: everything in sets of 4
    result = {
      setsA: totalPages / 4,
      pagesA: 4,
      setsB: 0,
      pagesB: 8,
      thicknessA: calcThickness(4),
      thicknessB: calcThickness(8),
      totalPages,
      warning: 'Paper is too thick for standard signatures. Using minimum set size.',
    };
  } else if (adjusted) {
    result.warning = `Set size reduced to ${setSize} pages due to 2mm thickness limit.`;
  }

  return result;
}

/**
 * Always ask whether perfect binding would do better as single pages — across
 * EVERY sheet on offer, not merely the one the paired layout happened to win
 * on, and on the margins the press could give back as well as the ones in force.
 *
 * Both halves matter, and dk's job needs both: 170 x 240 perfect-bound picks
 * 750 x 520 as the paired best (same 4 productions as 750 x 530, less waste),
 * while the nine-up that beats it — 3 x 3 singles, 9 pages against 8 — only
 * exists on 750 x 530 and only once the machine margin is given back. Anchored
 * to the winning sheet and to today's margins, the app had nothing to say.
 *
 * The margin answer is conditional: the pages must be white at their edges,
 * which a scan establishes and `whiteNeeded` states as a number the operator
 * can check by eye on a PDF that is not even loaded.
 */
export function calcSinglesOptions(
  pdf: PdfInfo,
  bleed: number,
  paired: ImpositionResult | null,
  cutMarks: number,
  relief?: MarginRelief,
  search?: { devices: PrintDevice[]; papers: PaperSize[] }
): SinglesAlternative | null {
  if (!paired) return null;
  const pagesPaired = paired.totalPagesPerSheet * pagesPerProduction('perfect');

  const pairs: { device: PrintDevice; paper: PaperSize }[] = search
    ? search.devices.flatMap(d => search.papers.filter(p => p.deviceId === d.id).map(p => ({ device: d, paper: p })))
    : [{ device: paired.device, paper: paired.paper }];

  type Cand = SinglesAlternative & { changes: number };
  let best: Cand | null = null;

  const consider = (
    device: PrintDevice,
    paper: PaperSize,
    useBleed: number,
    useCut: number,
    used: MarginRelief | undefined,
    conditional: boolean
  ) => {
    const wr = pdf.width + 2 * useBleed;
    const hr = pdf.height + 2 * useBleed;
    const res = calcImposition(wr, hr, device, paper, useCut, used);
    if (res.length === 0) return;
    const top = res.reduce((a, b) =>
      b.totalPagesPerSheet > a.totalPagesPerSheet ||
      (b.totalPagesPerSheet === a.totalPagesPerSheet && b.waste < a.waste) ? b : a
    );
    const pagesSingles = top.totalPagesPerSheet * pagesPerProduction('free-bind');
    if (pagesSingles <= pagesPaired) return;
    const changes = (useBleed !== bleed ? 1 : 0) + (useCut !== cutMarks ? 1 : 0);
    const cand: Cand = {
      better: true, result: top, pagesSingles, pagesPaired, wr, hr, needsMargin: conditional, changes,
      bleedNeeded: useBleed !== bleed ? useBleed : undefined,
      cutMarksNeeded: useCut !== cutMarks ? useCut : undefined,
    };
    // More pages first — that is the point. Then the cheapest way to get them:
    // no machine margin needed, then fewest settings touched, then less waste.
    const better =
      !best ||
      cand.pagesSingles > best.pagesSingles ||
      (cand.pagesSingles === best.pagesSingles &&
        (Number(cand.needsMargin) - Number(best.needsMargin) < 0 ||
          (cand.needsMargin === best.needsMargin &&
            (cand.changes < best.changes ||
              (cand.changes === best.changes && cand.result.waste < best.result.waste)))));
    if (better) best = cand;
  };

  // Settings worth trying: the ones in force first, then cut marks down to 0
  // and at most 1 mm off the bleed.
  const cuts = Array.from({ length: cutMarks + 1 }, (_, i) => cutMarks - i);
  const bleeds = bleed >= 1 ? [bleed, bleed - 1] : [bleed];
  for (const useBleed of bleeds) {
    for (const useCut of cuts) {
      for (const { device, paper } of pairs) consider(device, paper, useBleed, useCut, relief, false);
    }
  }
  for (const useBleed of bleeds) {
    for (const useCut of cuts) {
      for (const { device, paper } of pairs) {
        const max = maxMarginRelief(device, paper);
        if (max.short === 0 && max.long === 0) continue;
        consider(device, paper, useBleed, useCut, max, true);
      }
    }
  }
  if (!best) {
    // Nothing beat the pair. Report the plain singles layout anyway — "checked,
    // and pairs still win" is an answer; showing nothing is not.
    const wr = pdf.width + 2 * bleed;
    const hr = pdf.height + 2 * bleed;
    let plainBest: ImpositionResult | null = null;
    for (const { device, paper } of pairs) {
      for (const r of calcImposition(wr, hr, device, paper, cutMarks, relief)) {
        if (
          !plainBest ||
          r.totalPagesPerSheet > plainBest.totalPagesPerSheet ||
          (r.totalPagesPerSheet === plainBest.totalPagesPerSheet && r.waste < plainBest.waste)
        ) {
          plainBest = r;
        }
      }
    }
    if (!plainBest) return null;
    return {
      better: false,
      result: plainBest,
      pagesSingles: plainBest.totalPagesPerSheet * pagesPerProduction('free-bind'),
      pagesPaired,
      wr,
      hr,
      needsMargin: false,
    };
  }

  const winner: Cand = best;
  if (!winner.needsMargin) {
    const { changes: _drop, ...plain } = winner;
    return plain;
  }

  // Quote the least margin that does the job, not the whole margin — the
  // difference is the white each page has to carry.
  const useBleed = winner.bleedNeeded ?? bleed;
  const useCut = winner.cutMarksNeeded ?? cutMarks;
  const max = maxMarginRelief(winner.result.device, winner.result.paper);
  let needed = max;
  for (let f = 0.05; f <= 1.0001; f += 0.05) {
    const trial = { short: max.short * f, long: max.long * f };
    const res = calcImposition(winner.wr, winner.hr, winner.result.device, winner.result.paper, useCut, trial);
    const got = res.length ? Math.max(...res.map(r => r.totalPagesPerSheet)) : 0;
    if (got >= winner.result.totalPagesPerSheet) {
      // Round up to a tenth for a readable number, but never past the margin
      // itself — f reaching 1.0000000000000002 once quoted 11.1 mm of an 11 mm
      // margin, a figure the press cannot give.
      needed = {
        short: Math.min(max.short, Math.ceil(trial.short * 10) / 10),
        long: Math.min(max.long, Math.ceil(trial.long * 10) / 10),
      };
      break;
    }
  }
  const whiteNeeded = Math.max(0, Math.max(needed.short, needed.long) - useBleed + 1);
  const { changes: _drop, ...plain } = winner;
  return { ...plain, reliefNeeded: needed, whiteNeeded: Math.round(whiteNeeded * 10) / 10 };
}


/** Colour mode a digital press is clicked in (dk, 2026-12-04): a click per
 *  separation per printed side — CMYK 4, HP Indigo EPM (CMY, no K) 3, K only 1.
 *  Offset is not clicked: one impression per side, all units in one pass. */
export type InkMode = 'cmyk' | 'epm' | 'k';
export const INK_SEPARATIONS: Record<InkMode, number> = { cmyk: 4, epm: 3, k: 1 };
export function clicksForRun(sheets: number, sides: number, mode: InkMode, offset: boolean): number {
  return sheets * sides * (offset ? 1 : INK_SEPARATIONS[mode]);
}
