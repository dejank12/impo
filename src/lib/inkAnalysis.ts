import { BindingType, PageColorResult, SheetColorResult, DetectedColorSpace, ColorDetectionSource } from './types';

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

/** Operator-level CMY threshold. Any C/M/Y operand above this counts as color. */
const VECTOR_CMY_THRESHOLD = 0.005; // 0.5% — matches APFill's "operator" sensitivity
/** Raster fallback DPI (image-only pages). */
const RASTER_DPI = 150;
/** Raster channel divergence required to count a pixel as color (out of 255). */
const RASTER_CHANNEL_DELTA = 20;
/** Raster page area fraction required to flag a page color. */
const RASTER_AREA_THRESHOLD = 0.01; // 1%

// ---- Vector scan via PDF.js operator list ---------------------------------

interface VectorScanResult {
  hasColor: boolean;
  hasCmykImage: boolean;
  hasRgbImage: boolean;
  hasGrayImage: boolean;
  hasUnknownImage: boolean;
  maxCmy: number;
  maxK: number;
  reasons: string[];
}

/**
 * Scan a single page's operator list for CMY ink.
 * Looks at fill/stroke colors (sc/SC/scn/SCN/g/G/rg/RG/k/K) and image XObjects.
 */
async function scanPageVector(page: any, pdfjsLib: any): Promise<VectorScanResult> {
  const result: VectorScanResult = {
    hasColor: false,
    hasCmykImage: false,
    hasRgbImage: false,
    hasGrayImage: false,
    hasUnknownImage: false,
    maxCmy: 0,
    maxK: 0,
    reasons: [],
  };

  let opList: any;
  try {
    opList = await page.getOperatorList();
  } catch (err) {
    result.reasons.push('operator list unavailable');
    return result;
  }

  const OPS = pdfjsLib.OPS;
  const fnArray: number[] = opList.fnArray;
  const argsArray: any[] = opList.argsArray;

  // Track current colorspace for sc/scn (fill) and SC/SCN (stroke)
  let fillCS: 'DeviceGray' | 'DeviceRGB' | 'DeviceCMYK' | 'Pattern' | 'Other' = 'DeviceGray';
  let strokeCS: typeof fillCS = 'DeviceGray';

  const recordCmy = (c: number, m: number, y: number, label: string) => {
    const peak = Math.max(c, m, y);
    if (peak > result.maxCmy) result.maxCmy = peak;
    if (peak > VECTOR_CMY_THRESHOLD) {
      result.hasColor = true;
      if (result.reasons.length < 3) {
        result.reasons.push(`${label} C=${c.toFixed(2)} M=${m.toFixed(2)} Y=${y.toFixed(2)}`);
      }
    }
  };
  const recordK = (k: number) => {
    if (k > result.maxK) result.maxK = k;
  };
  const recordRgb = (r: number, g: number, b: number, label: string) => {
    // RGB color is "color" if channels diverge meaningfully
    const maxD = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
    if (maxD > result.maxCmy) result.maxCmy = maxD; // reuse field as "color magnitude"
    if (maxD > 0.02) {
      result.hasColor = true;
      if (result.reasons.length < 3) {
        result.reasons.push(`${label} R=${r.toFixed(2)} G=${g.toFixed(2)} B=${b.toFixed(2)}`);
      }
    }
  };

  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i];
    const args = argsArray[i];

    // Set fill/stroke colorspace
    if (op === OPS.setFillColorSpace || op === OPS.setStrokeColorSpace) {
      const csName = args?.[0];
      const isFill = op === OPS.setFillColorSpace;
      let mapped: typeof fillCS = 'Other';
      if (csName === 'DeviceGray' || csName === 'G') mapped = 'DeviceGray';
      else if (csName === 'DeviceRGB' || csName === 'RGB') mapped = 'DeviceRGB';
      else if (csName === 'DeviceCMYK' || csName === 'CMYK') mapped = 'DeviceCMYK';
      else if (csName === 'Pattern') mapped = 'Pattern';
      if (isFill) fillCS = mapped;
      else strokeCS = mapped;
      continue;
    }

    // Direct CMYK color: k / K
    if (op === OPS.setFillCMYKColor || op === OPS.setStrokeCMYKColor) {
      const [c = 0, m = 0, y = 0, k = 0] = args || [];
      recordCmy(c, m, y, op === OPS.setFillCMYKColor ? 'fill k' : 'stroke K');
      recordK(k);
      continue;
    }

    // Direct RGB: rg / RG
    if (op === OPS.setFillRGBColor || op === OPS.setStrokeRGBColor) {
      // pdf.js normalizes to 0-255; convert to 0-1
      const [r = 0, g = 0, b = 0] = args || [];
      const rN = r > 1 ? r / 255 : r;
      const gN = g > 1 ? g / 255 : g;
      const bN = b > 1 ? b / 255 : b;
      recordRgb(rN, gN, bN, op === OPS.setFillRGBColor ? 'fill rg' : 'stroke RG');
      continue;
    }

    // Gray: g / G — never color
    if (op === OPS.setFillGray || op === OPS.setStrokeGray) {
      const [k = 0] = args || [];
      // gray = (1 - k) in CMYK terms; we record as K ink
      recordK(typeof k === 'number' ? 1 - k : 0);
      continue;
    }

    // sc / scn (depend on current colorspace)
    if (op === OPS.setFillColor || op === OPS.setFillColorN ||
        op === OPS.setStrokeColor || op === OPS.setStrokeColorN) {
      const isFill = op === OPS.setFillColor || op === OPS.setFillColorN;
      const cs = isFill ? fillCS : strokeCS;
      if (cs === 'DeviceCMYK' && args && args.length >= 4) {
        const [c, m, y, k] = args;
        recordCmy(c, m, y, isFill ? 'fill scn(CMYK)' : 'stroke SCN(CMYK)');
        recordK(k);
      } else if (cs === 'DeviceRGB' && args && args.length >= 3) {
        const [r, g, b] = args;
        recordRgb(r, g, b, isFill ? 'fill scn(RGB)' : 'stroke SCN(RGB)');
      } else if (cs === 'DeviceGray' && args && args.length >= 1) {
        recordK(1 - args[0]);
      } else if (cs === 'Pattern' || cs === 'Other') {
        // Spot color / pattern / ICC — assume color to be safe
        if (args && args.length > 0) {
          // Many spot colors carry tint as last operand; treat any tint > threshold as color
          const tint = typeof args[args.length - 1] === 'number' ? args[args.length - 1] : 0;
          if (tint > VECTOR_CMY_THRESHOLD) {
            result.hasColor = true;
            if (result.reasons.length < 3) result.reasons.push(`spot/ICC tint=${tint.toFixed(2)}`);
            if (tint > result.maxCmy) result.maxCmy = tint;
          }
        }
      }
      continue;
    }

    // Image XObject — paintImageXObject / paintInlineImageXObject
    if (op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject ||
        op === OPS.paintImageMaskXObject) {
      // We don't know its colorspace cheaply from the op list; mark as unknown image
      // and rely on raster fallback if no other vector signal.
      result.hasUnknownImage = true;
      continue;
    }
  }

  return result;
}

// ---- Raster fallback ------------------------------------------------------

interface RasterResult {
  isColor: boolean;
  ratio: number;
}

async function rasterScanPage(page: any): Promise<RasterResult> {
  const scale = RASTER_DPI / 72;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;

  await page.render({ canvasContext: ctx, viewport }).promise;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;

  let colorPixels = 0;
  let totalPixels = 0;

  for (let j = 0; j < pixels.length; j += 4) {
    const r = pixels[j];
    const g = pixels[j + 1];
    const b = pixels[j + 2];
    const a = pixels[j + 3];
    if (a < 10) continue;
    totalPixels++;
    if (
      Math.abs(r - g) > RASTER_CHANNEL_DELTA ||
      Math.abs(r - b) > RASTER_CHANNEL_DELTA ||
      Math.abs(g - b) > RASTER_CHANNEL_DELTA
    ) {
      colorPixels++;
    }
  }

  // Cleanup
  canvas.width = 0;
  canvas.height = 0;

  const ratio = totalPixels > 0 ? colorPixels / totalPixels : 0;
  return { isColor: ratio > RASTER_AREA_THRESHOLD, ratio };
}

// ---- Public API -----------------------------------------------------------

/**
 * Analyze each page for color content.
 *
 * Strategy:
 *  1. Vector scan via PDF.js operator list — fast, exact for vector content.
 *  2. If page has only image XObjects (and no vector color signal), fall back
 *     to a 150-DPI raster scan with a stricter threshold to suppress
 *     anti-aliased K text that historically caused over-reporting.
 */
export async function analyzePdfColors(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void
): Promise<PageColorResult[]> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
  const results: PageColorResult[] = [];

  for (let i = 1; i <= doc.numPages; i++) {
    onProgress?.(i, doc.numPages);
    const page = await doc.getPage(i);

    const vec = await scanPageVector(page, pdfjsLib);

    let isColor = vec.hasColor;
    let source: ColorDetectionSource = 'vector';
    let reason = vec.reasons.length > 0 ? vec.reasons.join('; ') : 'no CMY operators';
    let ratio = vec.maxCmy * 100;

    // Fallback to raster only if vector said "no color" but the page contains
    // images we couldn't classify from the op list.
    if (!isColor && vec.hasUnknownImage) {
      try {
        const rast = await rasterScanPage(page);
        source = 'raster';
        ratio = rast.ratio * 100;
        isColor = rast.isColor;
        reason = rast.isColor
          ? `raster image color ratio ${(rast.ratio * 100).toFixed(2)}%`
          : `raster image K-only (${(rast.ratio * 100).toFixed(2)}% < ${(RASTER_AREA_THRESHOLD * 100).toFixed(1)}%)`;
      } catch (err) {
        reason = 'raster fallback failed: ' + String(err);
      }
    }

    results.push({
      pageNumber: i,
      isColor,
      colorPixelRatio: Math.round(ratio * 100) / 100,
      maxCmy: Math.round(vec.maxCmy * 10000) / 10000,
      kInk: Math.round(vec.maxK * 10000) / 10000,
      source,
      reason,
    });

    page.cleanup();
  }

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

    for (let i = 0; i < sigSize / 4; i++) {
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
