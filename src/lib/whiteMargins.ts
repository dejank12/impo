import { loadMupdf } from './mupdfLoader';
import { yieldToBrowser } from './inkAnalysis';

/**
 * How much white space every page carries around its trim — the measurement
 * behind packing productions into the press's non-printable margin.
 *
 * ## Why this renders instead of reading the content stream
 * ImpoZilla's edge check walks the page's operators and boxes everything that
 * is *painted* (its own header: "it errs towards reporting"). A white rectangle
 * left behind by a normaliser or the creating app is painted, so it counts as
 * ink and the page reports zero margin — the false positives dk keeps hitting.
 * A render cannot make that mistake: white on white puts no ink down. What is
 * measured here is what the press will actually lay.
 *
 * Deliberately NOT measured: spot varnish or a white ink plate, which a
 * DeviceRGB render cannot see. Neither exists in this shop's digital work.
 */

const RENDER_DPI = 36; // a bbox needs no detail; 36 keeps a 140-page book quick
/** Below this on any channel a pixel counts as ink. 247 ignores anti-aliasing
 *  fringes and the faint grey some RIPs leave on a "white" background. */
const INK_THRESHOLD = 247;

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/**
 * Bounding box of inked pixels, in pixels; null when the page is blank.
 * Pure, so it can be tested without MuPDF.
 */
export function inkBounds(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  stride: number
): Rect | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * stride;
    for (let x = 0; x < width; x++) {
      const i = row + x * stride;
      // stride is components + alpha; an alpha of 0 is unpainted, not white.
      if (stride === 4 && pixels[i + 3] === 0) continue;
      if (pixels[i] < INK_THRESHOLD || pixels[i + 1] < INK_THRESHOLD || pixels[i + 2] < INK_THRESHOLD) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** What the PDF's page box turned out to be, relative to the job's trim size. */
export type MarginBasis = 'trim' | 'trim+bleed' | 'unknown';

export interface PageMargins {
  page: number;
  /** Clear millimetres from the TRIM edge to the first ink, per side. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  blank: boolean;
}

export interface WhiteMarginScan {
  pages: PageMargins[];
  basis: MarginBasis;
  /** The rendered page box in mm — what `basis` was decided from. */
  pageW: number;
  pageH: number;
}

/**
 * Decide what the rendered page box is: the trim itself, or the trim with the
 * bleed baked in. Anything else and the scan refuses to guess — the numbers
 * would be off by exactly the amount that matters.
 */
export function classifyBasis(
  pageW: number,
  pageH: number,
  trimW: number,
  trimH: number,
  bleed: number,
  tolerance = 1.5
): MarginBasis {
  const near = (a: number, b: number) => Math.abs(a - b) <= tolerance;
  if (near(pageW, trimW) && near(pageH, trimH)) return 'trim';
  if (near(pageW, trimW + 2 * bleed) && near(pageH, trimH + 2 * bleed)) return 'trim+bleed';
  return 'unknown';
}

export async function scanWhiteMargins(
  data: ArrayBuffer,
  trimW: number,
  trimH: number,
  bleed: number,
  onProgress?: (current: number, total: number) => void
): Promise<WhiteMarginScan> {
  const mupdf = await loadMupdf();
  const { Document, ColorSpace, Matrix } = mupdf;
  const doc = Document.openDocument(new Uint8Array(data), 'application/pdf');
  const scale = RENDER_DPI / 72;
  const matrix = Matrix.scale(scale, scale);
  const PT_TO_MM = 25.4 / 72;

  const pages: PageMargins[] = [];
  let basis: MarginBasis = 'unknown';
  let pageW = 0;
  let pageH = 0;

  try {
    const total = doc.countPages();
    for (let i = 0; i < total; i++) {
      onProgress?.(i + 1, total);
      await yieldToBrowser(); // the renders are synchronous WASM — see inkAnalysis
      const page = doc.loadPage(i);
      try {
        const [bx0, by0, bx1, by1] = page.getBounds();
        const wMm = Math.abs(bx1 - bx0) * PT_TO_MM;
        const hMm = Math.abs(by1 - by0) * PT_TO_MM;
        if (i === 0) {
          pageW = Math.round(wMm * 10) / 10;
          pageH = Math.round(hMm * 10) / 10;
          basis = classifyBasis(pageW, pageH, trimW, trimH, bleed);
        }
        const pix = page.toPixmap(matrix, ColorSpace.DeviceRGB, false);
        const w = pix.getWidth();
        const h = pix.getHeight();
        const stride = pix.getNumberOfComponents() + pix.getAlpha();
        const box = inkBounds(pix.getPixels(), w, h, stride);
        pix.destroy();

        // Ink inset from the rendered page edge, in mm.
        const mmX = wMm / w;
        const mmY = hMm / h;
        // A page box that bakes the bleed in sits `bleed` outside the trim, so
        // the clear space measured from the TRIM edge is that much smaller.
        const off = basis === 'trim+bleed' ? bleed : 0;
        pages.push(
          box
            ? {
                page: i + 1,
                left: Math.max(0, box.x0 * mmX - off),
                right: Math.max(0, (w - box.x1) * mmX - off),
                top: Math.max(0, box.y0 * mmY - off),
                bottom: Math.max(0, (h - box.y1) * mmY - off),
                blank: false,
              }
            // A blank page constrains nothing; report the whole page as clear.
            : { page: i + 1, left: wMm / 2, right: wMm / 2, top: hMm / 2, bottom: hMm / 2, blank: true }
        );
      } finally {
        page.destroy();
      }
    }
  } finally {
    doc.destroy();
  }

  return { pages, basis, pageW, pageH };
}

export interface ReliefPlan {
  /** Millimetres the outer productions may cross into the machine margin. */
  shortRelief: number;
  longRelief: number;
  /** Pages that break the rule this plan assumes — the ones dk should open. */
  offenders: number[];
  /** The white margin the plan leans on (the worst page it still honours). */
  shortWhite: number;
  longWhite: number;
}

/**
 * Work out how far productions could intrude, allowing a few pages to break
 * the rule.
 *
 * Every page has to fit every slot — the app does not know which page lands
 * where — so the governing white margin per axis is the WORST page. One
 * artefact-ridden page would therefore veto the whole gain, which is why this
 * walks outwards: 0 offenders first, then 1, then 2… and stops at the first
 * count that actually buys a better layout. The caller shows the offenders so
 * the operator can open those pages and decide.
 *
 * `betterAt` returns pages-per-sheet for a given relief; the search stops at
 * the first strict improvement over `baselinePages`.
 */
export function planMarginRelief(
  scan: WhiteMarginScan,
  bleed: number,
  safety: number,
  baselinePages: number,
  betterAt: (shortRelief: number, longRelief: number) => number,
  maxOffenders = 10
): ReliefPlan | null {
  if (scan.basis === 'unknown' || scan.pages.length === 0) return null;

  // Per axis, the clear space the sheet edge would eat into. The short axis of
  // the sheet takes the page's left/right; the long axis its top/bottom.
  const shortVals = scan.pages.map(p => ({ page: p.page, v: Math.min(p.left, p.right) }));
  const longVals = scan.pages.map(p => ({ page: p.page, v: Math.min(p.top, p.bottom) }));
  const asc = (a: { v: number }, b: { v: number }) => a.v - b.v;
  const sortedShort = [...shortVals].sort(asc);
  const sortedLong = [...longVals].sort(asc);

  const cap = Math.min(maxOffenders, Math.max(0, scan.pages.length - 1));
  for (let k = 0; k <= cap; k++) {
    const shortWhite = sortedShort[k].v;
    const longWhite = sortedLong[k].v;
    // Bleed is blank by definition, so it counts towards the intrusion too.
    const shortRelief = Math.max(0, shortWhite + bleed - safety);
    const longRelief = Math.max(0, longWhite + bleed - safety);
    if (shortRelief === 0 && longRelief === 0) continue;
    if (betterAt(shortRelief, longRelief) > baselinePages) {
      const offenders = [
        ...sortedShort.slice(0, k).filter(e => e.v < shortWhite),
        ...sortedLong.slice(0, k).filter(e => e.v < longWhite),
      ].map(e => e.page);
      return {
        shortRelief,
        longRelief,
        offenders: [...new Set(offenders)].sort((a, b) => a - b),
        shortWhite,
        longWhite,
      };
    }
  }
  return null;
}
