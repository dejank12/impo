import { BindingType, PdfInfo, PrintDevice, PaperSize, ImpositionResult, SignatureSplit } from './types';

export function calcRealDimensions(
  pdf: PdfInfo,
  bleed: number,
  binding: BindingType
): { wr: number; hr: number } {
  const { width: w, height: h } = pdf;
  switch (binding) {
    case 'perfect':
      return { wr: w + 2 * bleed, hr: h + 2 * bleed };
    case 'perfect-sawing':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
    case 'hardcover':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
    case 'saddle-stitch':
      return { wr: 2 * w + 2 * bleed, hr: h + 2 * bleed };
  }
}

export function calcSpineThickness(pages: number, paperThickness: number): number {
  return (pages / 2) * paperThickness;
}

export function calcCoverDimensions(
  pdf: PdfInfo,
  bleed: number,
  binding: BindingType,
  spineThickness: number
): { wr: number; hr: number } {
  const { width: w, height: h } = pdf;
  const rt = spineThickness;
  switch (binding) {
    case 'perfect':
      return { wr: 2 * w + rt + 1 + 2 * bleed, hr: h + 2 * bleed };
    case 'perfect-sawing':
      return { wr: 2 * w + 1.15 * rt + 1 + 2 * bleed, hr: h + 2 * bleed };
    case 'hardcover':
      return {
        wr: 2 * (w - 4 + 10) + rt * 1.15 + 4 + 2 * 20,
        hr: h + 6 + 2 * 20,
      };
    case 'saddle-stitch':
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

function getEffectiveShortMargin(device: PrintDevice, shortSide: number): number {
  if (device.maxPrintableWidth != null && device.minShortSideMargin != null) {
    return Math.max(device.minShortSideMargin, (shortSide - device.maxPrintableWidth) / 2);
  }
  return device.shortSideMargin;
}

export function calcImposition(
  wr: number,
  hr: number,
  device: PrintDevice,
  paper: PaperSize,
  cutMarks: number
): ImpositionResult[] {
  const sw = Math.min(paper.width, paper.height);
  const lw = Math.max(paper.width, paper.height);

  const effectiveShortMargin = getEffectiveShortMargin(device, sw);
  const printableShort = sw - 2 * effectiveShortMargin - 2 * cutMarks;
  const printableLong = lw - 2 * device.longSideMargin - 2 * cutMarks;

  if (printableShort <= 0 || printableLong <= 0) return [];

  // printable area (width=short, height=long is arbitrary, we try both orientations)
  const results: ImpositionResult[] = [];

  for (const orient of ['portrait', 'landscape'] as const) {
    // Try fitting on the sheet in both paper orientations (short×long vs long×short)
    for (const [pw, ph] of [[printableShort, printableLong], [printableLong, printableShort]]) {
      const fit = tryFit(wr, hr, pw, ph, orient);
      if (fit.cols > 0 && fit.rows > 0) {
        const total = fit.cols * fit.rows;
        const sheetArea = paper.width * paper.height;
        const usedArea = fit.usedW * fit.usedH;
        const waste = ((sheetArea - usedArea) / sheetArea) * 100;
        results.push({
          device,
          paper,
          cols: fit.cols,
          rows: fit.rows,
          orientation: orient,
          waste: Math.round(waste * 10) / 10,
          totalPagesPerSheet: total,
          usedWidth: fit.usedW,
          usedHeight: fit.usedH,
          printableWidth: pw,
          printableHeight: ph,
        });
      }
    }
  }

  // Deduplicate (same cols×rows×orientation)
  const seen = new Set<string>();
  return results.filter(r => {
    const key = `${r.cols}x${r.rows}-${r.orientation}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getBestResults(results: ImpositionResult[]): ImpositionResult[] {
  if (results.length === 0) return [];
  // Sort by most pages per sheet desc, then least waste
  return [...results].sort((a, b) => {
    if (b.totalPagesPerSheet !== a.totalPagesPerSheet)
      return b.totalPagesPerSheet - a.totalPagesPerSheet;
    return a.waste - b.waste;
  });
}
