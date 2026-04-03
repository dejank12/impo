import { BindingType, PageColorResult, SheetColorResult, DetectedColorSpace } from './types';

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

/**
 * Analyze each page for color content by rendering at low DPI and scanning pixels.
 * Uses pdfjs-dist (already loaded in project).
 */
export async function analyzePdfColors(
  data: ArrayBuffer,
  onProgress?: (current: number, total: number) => void
): Promise<PageColorResult[]> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
  const results: PageColorResult[] = [];
  const DPI = 72;
  const SCALE = DPI / 72; // pdfjs default is 72 DPI, so scale=1

  for (let i = 1; i <= doc.numPages; i++) {
    onProgress?.(i, doc.numPages);
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: SCALE });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;

    await page.render({ canvasContext: ctx, viewport }).promise;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = imageData.data;
    let colorPixels = 0;
    let totalPixels = 0;
    const THRESHOLD = 10;

    for (let j = 0; j < pixels.length; j += 4) {
      const r = pixels[j];
      const g = pixels[j + 1];
      const b = pixels[j + 2];
      const a = pixels[j + 3];
      if (a < 10) continue; // skip transparent
      totalPixels++;
      if (Math.abs(r - g) > THRESHOLD || Math.abs(r - b) > THRESHOLD || Math.abs(g - b) > THRESHOLD) {
        colorPixels++;
      }
    }

    const ratio = totalPixels > 0 ? colorPixels / totalPixels : 0;
    results.push({
      pageNumber: i,
      isColor: ratio > 0.003, // 0.3% threshold
      colorPixelRatio: Math.round(ratio * 10000) / 100,
    });

    // Clean up
    canvas.width = 0;
    canvas.height = 0;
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
  const n = pageResults.length;

  if (binding === 'perfect' || binding === 'free-bind') {
    return composePerfect(pageResults);
  }

  if (binding === 'saddle-stitch') {
    return composeSaddleStitch(pageResults);
  }

  if ((binding === 'perfect-sawing' || binding === 'hardcover') && signatureSetSizes) {
    return composeSawing(pageResults, signatureSetSizes);
  }

  // Fallback to perfect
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
  // Pad to multiple of 4
  const n = pages.length;
  const padded = Math.ceil(n / 4) * 4;

  // Create lookup: page number -> isColor (padded pages are K)
  const colorMap = new Map<number, boolean>();
  for (const p of pages) colorMap.set(p.pageNumber, p.isColor);
  for (let i = n + 1; i <= padded; i++) colorMap.set(i, false);

  const sheets: SheetColorResult[] = [];
  const halfSheets = padded / 2;

  // Booklet order: sheet i has pages [2i+1, 2i+2, N-2i, N-2i-1] (0-indexed i)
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

  // Pad total to match signature sets
  const totalSigPages = sets.setsA * sets.pagesA + sets.setsB * sets.pagesB;
  for (let i = n + 1; i <= totalSigPages; i++) colorMap.set(i, false);

  const allSheets: SheetColorResult[] = [];
  let pageOffset = 0;

  // Build signatures: first setsA of pagesA, then setsB of pagesB
  const signatures: number[] = [];
  for (let i = 0; i < sets.setsA; i++) signatures.push(sets.pagesA);
  for (let i = 0; i < sets.setsB; i++) signatures.push(sets.pagesB);

  for (const sigSize of signatures) {
    // Within each signature, use saddle-stitch booklet logic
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
