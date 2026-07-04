import { BindingType, PageColorResult, SheetColorResult, DetectedColorSpace, ColorDetectionSource } from './types';

/** Optional per-page CMYK override (e.g. imported from APFill .xls). Values 0–100. */
export type CmykOverride = Map<number, { C: number; M: number; Y: number; K: number }>;

/**
 * Detect dominant color space by scanning raw PDF bytes for colorspace entries.
 */
export function detectColorSpace(data: ArrayBuffer): DetectedColorSpace {
  const bytes = new Uint8Array(data);
  const text = new TextDecoder('latin1').decode(bytes);

  const hasCMYK =
    /\/DeviceCMYK/i.test(text) ||
    (/\/ICCBased/.test(text) && /CMYK/i.test(text)) ||
    (/\/ICCBased/.test(text) && /\/N\s*4/.test(text)) ||
    /\/Separation\s/.test(text);
  const hasRGB =
    /\/DeviceRGB/i.test(text) ||
    (/\/ICCBased/.test(text) && /\/N\s*3/.test(text));
  const hasGray =
    /\/DeviceGray/i.test(text) ||
    (/\/ICCBased/.test(text) && /\/N\s*1/.test(text));

  if (hasCMYK) return 'CMYK';
  if (hasRGB) return 'RGB';
  if (hasGray) return 'Gray';
  return 'Unknown';
}

// ---- Tunables -------------------------------------------------------------

/** Render DPI for MuPDF CMYK pixmap. 150 matches APFill's default. */
const RENDER_DPI = 150;
/** Per-pixel CMY ink threshold (out of 255). ~2% — ignores anti-aliasing noise. */
const PIXEL_CMY_THRESHOLD = 5;
/** Page-level coverage threshold (%). Page is "color" if any of C/M/Y exceeds this. APFill-strict ≈ 0.05%. */
const PAGE_COLOR_THRESHOLD_PERCENT = 0.05;

/**
 * Testable helper: walk raw CMYK pixmap samples and compute both
 * DENSITY (mean ink per channel, %) and inked AREA % (share of pixels
 * carrying any ink above the noise threshold). Density is what an 8% tint
 * page reports as ~8%; area is what the same page reports as ~100%.
 */
export function measureCmykSamples(samples: Uint8Array | Uint8ClampedArray, stride: number) {
  let totalPixels = 0;
  let cSum = 0, mSum = 0, ySum = 0, kSum = 0;
  let colorPixels = 0;
  let inkedPixels = 0;
  let maxCmyVal = 0;
  for (let p = 0; p < samples.length; p += stride) {
    const c = samples[p];
    const m = samples[p + 1];
    const y = samples[p + 2];
    const k = samples[p + 3];
    totalPixels++;
    cSum += c; mSum += m; ySum += y; kSum += k;
    const peakCmy = Math.max(c, m, y);
    if (peakCmy > maxCmyVal) maxCmyVal = peakCmy;
    if (peakCmy > PIXEL_CMY_THRESHOLD) colorPixels++;
    if (Math.max(peakCmy, k) > PIXEL_CMY_THRESHOLD) inkedPixels++;
  }
  const denom = totalPixels * 255 || 1;
  return {
    totalPixels,
    colorPixels,
    inkedPixels,
    maxCmyVal,
    cyanPct: (cSum / denom) * 100,
    magentaPct: (mSum / denom) * 100,
    yellowPct: (ySum / denom) * 100,
    blackPct: (kSum / denom) * 100,
    colorRatioPct: totalPixels > 0 ? (colorPixels / totalPixels) * 100 : 0,
    inkedAreaPct: totalPixels > 0 ? (inkedPixels / totalPixels) * 100 : 0,
  };
}

// ---- MuPDF lazy loader ----------------------------------------------------

let mupdfPromise: Promise<typeof import('mupdf')> | null = null;
function loadMupdf() {
  if (!mupdfPromise) {
    mupdfPromise = import('mupdf');
  }
  return mupdfPromise;
}

// ---- Public API -----------------------------------------------------------

/**
 * Analyze each page for color content using MuPDF CMYK pixmap rendering.
 *
 * For every page we render a 150-DPI DeviceCMYK pixmap, then walk the raw
 * samples 4 bytes at a time to compute real C/M/Y/K coverage percentages —
 * directly comparable to APFill's xlsx output.
 *
 * A page is flagged "color" when any of C/M/Y coverage > 0.05%.
 */
export async function analyzePdfColors(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void,
  apfillOverride?: CmykOverride
): Promise<PageColorResult[]> {
  const mupdf = await loadMupdf();
  const { Document, ColorSpace, Matrix } = mupdf;

  const doc = Document.openDocument(new Uint8Array(data), 'application/pdf');
  const numPages = doc.countPages();
  const results: PageColorResult[] = [];

  const scale = RENDER_DPI / 72;
  const matrix = Matrix.scale(scale, scale);

  for (let i = 0; i < numPages; i++) {
    onProgress?.(i + 1, numPages);
    const page = doc.loadPage(i);

    let result: PageColorResult;
    try {
      const pixmap = page.toPixmap(matrix, ColorSpace.DeviceCMYK, false);
      const samples = pixmap.getPixels();
      const numComponents = pixmap.getNumberOfComponents(); // should be 4 (CMYK)
      const alpha = pixmap.getAlpha();
      const stride = numComponents + alpha;

      const m = measureCmykSamples(samples, stride);
      const { totalPixels, colorPixels, maxCmyVal } = m;
      const cyanPct = m.cyanPct;
      const magentaPct = m.magentaPct;
      const yellowPct = m.yellowPct;
      const mupdfBlackPct = m.blackPct;
      const inkedAreaPct = m.inkedAreaPct;
      // K is measured from the same DeviceCMYK pixmap as C/M/Y. Matches APFill
      // within ~1%. The previous Ghostscript inkcov pipeline applied
      // black-generation/UCR during separation and inflated K ~4× on
      // RGB-source pages; rejected.
      const apf = apfillOverride?.get(i + 1);
      const cyanFinal     = apf ? apf.C : cyanPct;
      const magentaFinal  = apf ? apf.M : magentaPct;
      const yellowFinal   = apf ? apf.Y : yellowPct;
      const blackPct      = apf ? apf.K : mupdfBlackPct;
      const kSource: ColorDetectionSource = apf ? 'apfill-xls' : 'mupdf-cmyk';
      const colorRatioPct = totalPixels > 0 ? (colorPixels / totalPixels) * 100 : 0;

      const isColor =
        cyanFinal    > PAGE_COLOR_THRESHOLD_PERCENT ||
        magentaFinal > PAGE_COLOR_THRESHOLD_PERCENT ||
        yellowFinal  > PAGE_COLOR_THRESHOLD_PERCENT;

      result = {
        pageNumber: i + 1,
        isColor,
        colorPixelRatio: Math.round(colorRatioPct * 100) / 100,
        maxCmy: Math.round((maxCmyVal / 255) * 10000) / 10000,
        kInk: Math.round((blackPct / 100) * 10000) / 10000,
        cyan: Math.round(cyanFinal * 1000) / 1000,
        magenta: Math.round(magentaFinal * 1000) / 1000,
        yellow: Math.round(yellowFinal * 1000) / 1000,
        black: Math.round(blackPct * 1000) / 1000,
        // Inked-area is always measured from the pixmap — an APFill XLS
        // override deliberately does NOT touch this field (density and
        // area are different quantities).
        inkedAreaPct: Math.round(inkedAreaPct * 100) / 100,
        source: kSource,
        reason: isColor
          ? `CMY coverage C=${cyanFinal.toFixed(3)}% M=${magentaFinal.toFixed(3)}% Y=${yellowFinal.toFixed(3)}%` +
            (apf ? ' (imported from APFill XLS)' : ' (MuPDF CMYK pixmap)')
          : `K-only (CMY all < ${PAGE_COLOR_THRESHOLD_PERCENT}%)` +
            (apf ? ' (imported from APFill XLS)' : ' (MuPDF CMYK pixmap)'),
      };

      pixmap.destroy();
    } catch (err) {
      result = {
        pageNumber: i + 1,
        isColor: false,
        colorPixelRatio: 0,
        source: 'mupdf-cmyk' as ColorDetectionSource,
        reason: 'MuPDF render failed: ' + String(err),
      };
    }

    results.push(result);
    page.destroy();
  }

  doc.destroy();
  return results;
}

/**
 * Compose pages into physical sheets based on binding type.
 */
export function composeSheets(
  pageResults: PageColorResult[],
  binding: BindingType,
  signatureSetSizes?: { pagesA: number; setsA: number; pagesB: number; setsB: number }
): SheetColorResult[] {
  if (binding === 'perfect' || binding === 'free-bind') {
    return composePerfect(pageResults);
  }

  if (binding === 'saddle-stitch') {
    return composeSaddleStitch(pageResults);
  }

  if ((binding === 'perfect-sawing' || binding === 'hardcover') && signatureSetSizes) {
    return composeSawing(pageResults, signatureSetSizes);
  }

  return composePerfect(pageResults);
}

function composePerfect(pages: PageColorResult[]): SheetColorResult[] {
  const sheets: SheetColorResult[] = [];
  for (let i = 0; i < pages.length; i += 2) {
    const sheetPages = [pages[i].pageNumber];
    if (i + 1 < pages.length) sheetPages.push(pages[i + 1].pageNumber);

    const isColor = sheetPages.some(pn => {
      const p = pages.find(pp => pp.pageNumber === pn);
      return p?.isColor ?? false;
    });

    sheets.push({
      sheetNumber: sheets.length + 1,
      isColor,
      pages: sheetPages,
    });
  }
  return sheets;
}

function composeSaddleStitch(pages: PageColorResult[]): SheetColorResult[] {
  const n = pages.length;
  const padded = Math.ceil(n / 4) * 4;

  const colorMap = new Map<number, boolean>();
  for (const p of pages) colorMap.set(p.pageNumber, p.isColor);
  for (let i = n + 1; i <= padded; i++) colorMap.set(i, false);

  const sheets: SheetColorResult[] = [];

  for (let i = 0; i < padded / 4; i++) {
    const p1 = 2 * i + 1;
    const p2 = 2 * i + 2;
    const p3 = padded - 2 * i;
    const p4 = padded - 2 * i - 1;
    const sheetPages = [p1, p2, p3, p4];

    const isColor = sheetPages.some(pn => colorMap.get(pn) ?? false);
    sheets.push({
      sheetNumber: sheets.length + 1,
      isColor,
      pages: sheetPages.sort((a, b) => a - b),
    });
  }
  return sheets;
}

export interface SideResult {
  sheetNumber: number;
  side: 'front' | 'back';
  pages: [number, number];
  isColor: boolean;
  cyan: number;
  magenta: number;
  yellow: number;
  black: number;
}

/**
 * Compose imposed duplex sides for sheet-imposing bindings.
 * Each sheet has 4 PDF pages; we split into front (outer pair) and back (inner pair).
 * Per-channel % uses MAX of the two pages on the side (matches the Color/K-only verdict).
 * Returns [] for bindings without sheet imposition.
 */
export function composeSides(
  pageResults: PageColorResult[],
  binding: BindingType,
  signatureSetSizes?: { pagesA: number; setsA: number; pagesB: number; setsB: number }
): SideResult[] {
  if (
    binding !== 'saddle-stitch' &&
    binding !== 'perfect-sawing' &&
    binding !== 'hardcover'
  ) {
    return [];
  }

  const sheets = composeSheets(pageResults, binding, signatureSetSizes);
  const pageMap = new Map<number, PageColorResult>();
  for (const p of pageResults) pageMap.set(p.pageNumber, p);

  const sides: SideResult[] = [];

  for (const sheet of sheets) {
    if (sheet.pages.length < 2) continue;
    const sorted = [...sheet.pages].sort((a, b) => a - b);
    // sorted = [low1, low2, high1, high2] for 4-page sheets
    // outer pair = lowest + highest, inner pair = the two in the middle
    const outer: [number, number] =
      sorted.length === 4 ? [sorted[0], sorted[3]] : [sorted[0], sorted[sorted.length - 1]];
    const inner: [number, number] | null =
      sorted.length === 4 ? [sorted[1], sorted[2]] : null;

    const buildSide = (
      pair: [number, number],
      side: 'front' | 'back'
    ): SideResult => {
      const a = pageMap.get(pair[0]);
      const b = pageMap.get(pair[1]);
      const c = Math.max(a?.cyan ?? 0, b?.cyan ?? 0);
      const m = Math.max(a?.magenta ?? 0, b?.magenta ?? 0);
      const y = Math.max(a?.yellow ?? 0, b?.yellow ?? 0);
      const k = Math.max(
        a?.black ?? (a?.kInk !== undefined ? a.kInk * 100 : 0),
        b?.black ?? (b?.kInk !== undefined ? b.kInk * 100 : 0)
      );
      const isColor = (a?.isColor ?? false) || (b?.isColor ?? false);
      return {
        sheetNumber: sheet.sheetNumber,
        side,
        pages: pair,
        isColor,
        cyan: c,
        magenta: m,
        yellow: y,
        black: k,
      };
    };

    sides.push(buildSide(outer, 'front'));
    if (inner) sides.push(buildSide(inner, 'back'));
  }

  return sides;
}

function composeSawing(
  pages: PageColorResult[],
  sets: { pagesA: number; setsA: number; pagesB: number; setsB: number }
): SheetColorResult[] {
  const n = pages.length;
  const colorMap = new Map<number, boolean>();
  for (const p of pages) colorMap.set(p.pageNumber, p.isColor);

  const totalSigPages = sets.setsA * sets.pagesA + sets.setsB * sets.pagesB;
  for (let i = n + 1; i <= totalSigPages; i++) colorMap.set(i, false);

  const allSheets: SheetColorResult[] = [];
  let pageOffset = 0;

  const signatures: number[] = [];
  for (let i = 0; i < sets.setsA; i++) signatures.push(sets.pagesA);
  for (let i = 0; i < sets.setsB; i++) signatures.push(sets.pagesB);

  for (const sigSize of signatures) {
    const sigStart = pageOffset + 1;
    const sigEnd = pageOffset + sigSize;

    for (let i = sigSize / 4 - 1; i >= 0; i--) {
      const p1 = sigStart + 2 * i;
      const p2 = sigStart + 2 * i + 1;
      const p3 = sigEnd - 2 * i;
      const p4 = sigEnd - 2 * i - 1;
      const sheetPages = [p1, p2, p3, p4];

      const isColor = sheetPages.some(pn => colorMap.get(pn) ?? false);
      allSheets.push({
        sheetNumber: allSheets.length + 1,
        isColor,
        pages: sheetPages.sort((a, b) => a - b),
      });
    }

    pageOffset += sigSize;
  }

  return allSheets;
}
