// Coverage of a PRINTED SHEET, from the coverage of the PDF page (dk, 2026-12-07).
// The type of imposition does not matter here: n pages of W × H on a sheet put
// down n × (page coverage × page area) of ink, and the sheet's coverage is that
// divided by the sheet's area. HP Indigo reports coverage against its largest
// sheet, 750 × 530 mm, whatever sheet the job ran on, so the same ink is also
// quoted against that.
import type { Cmyk } from './coverageSummary';

export const HP_MAX_SHEET = { w: 750, h: 530 } as const;
const FIT_TOLERANCE_MM = 0.5;
/** Above this share of the sheet the pages cannot fit (rounding of PDF boxes allowed). */
export const OVERFULL_RATIO = 1.005;

export interface SheetCoverage {
  /** Share of the sheet the n pages take: n × page area / sheet area. */
  ratio: number;
  cov: Cmyk;
}

export function scaleCoverage(c: Cmyk, r: number): Cmyk {
  return {
    cyan: c.cyan * r, magenta: c.magenta * r, yellow: c.yellow * r, black: c.black * r, total: c.total * r,
    epm: { cyan: c.epm.cyan * r, magenta: c.epm.magenta * r, yellow: c.epm.yellow * r, total: c.epm.total * r },
  };
}

/** Null when the numbers make no sheet (zero sizes, no pages). A ratio above 1
 *  means the pages do not fit the sheet's area; the caller says so. */
export function sheetCoverage(page: Cmyk, pageW: number, pageH: number, n: number, sheetW: number, sheetH: number): SheetCoverage | null {
  if (!(pageW > 0 && pageH > 0 && n > 0 && sheetW > 0 && sheetH > 0)) return null;
  const ratio = (n * pageW * pageH) / (sheetW * sheetH);
  return { ratio, cov: scaleCoverage(page, ratio) };
}

/** How many pages of W × H fit the sheet in a plain grid, either way round. */
export function pagesThatFit(pageW: number, pageH: number, sheetW: number, sheetH: number): number {
  if (!(pageW > 0 && pageH > 0 && sheetW > 0 && sheetH > 0)) return 0;
  // A PDF box reads 210.0016 for an A4; half a millimetre is not a page less.
  sheetW += FIT_TOLERANCE_MM; sheetH += FIT_TOLERANCE_MM;
  const a = Math.floor(sheetW / pageW) * Math.floor(sheetH / pageH);
  const b = Math.floor(sheetW / pageH) * Math.floor(sheetH / pageW);
  return Math.max(a, b);
}
