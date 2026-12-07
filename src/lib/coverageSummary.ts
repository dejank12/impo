// Ink coverage figures shared by the Color Whisperer screen and its report, so
// the two can never quote different averages (v2.7). Density per channel in %
// (0–100) as measured from the MuPDF CMYK pixmap; K falls back to kInk.
import type { PageColorResult } from './types';

/** HP Indigo EPM: CMY only, black built from C + M + Y. */
export interface Epm { cyan: number; magenta: number; yellow: number; total: number }

export interface Cmyk { cyan: number; magenta: number; yellow: number; black: number; total: number; epm: Epm }

export interface PageCoverage extends Cmyk {
  page: number;
  isColor: boolean;
  /** Share of the page carrying any ink (%), when measured. */
  inkedArea?: number;
}

export interface CoverageSummary {
  /** All measured pages — the "Average ink coverage" figure on screen. */
  all: Cmyk;
  color: Cmyk | null;
  bw: Cmyk | null;
  /** The page with the highest total coverage. */
  heaviest: PageCoverage | null;
  pages: PageCoverage[];
}

const measured = (p: PageColorResult) =>
  !(p.cyan === undefined && p.magenta === undefined && p.yellow === undefined && p.black === undefined && p.kInk === undefined);

export function pageCoverage(p: PageColorResult): PageCoverage {
  const cyan = p.cyan ?? 0;
  const magenta = p.magenta ?? 0;
  const yellow = p.yellow ?? 0;
  const black = p.black ?? (p.kInk !== undefined ? p.kInk * 100 : 0);
  // Measured per pixel when the analysis ran; otherwise capped on the page
  // figures, which can only read the same or higher.
  const ec = p.epmCyan ?? Math.min(100, cyan + black);
  const em = p.epmMagenta ?? Math.min(100, magenta + black);
  const ey = p.epmYellow ?? Math.min(100, yellow + black);
  return {
    page: p.pageNumber, isColor: p.isColor, cyan, magenta, yellow, black, total: cyan + magenta + yellow + black,
    epm: { cyan: ec, magenta: em, yellow: ey, total: ec + em + ey },
    inkedArea: p.inkedAreaPct,
  };
}

const mean = (xs: PageCoverage[]): Cmyk | null => {
  if (xs.length === 0) return null;
  const s = xs.reduce((a, p) => ({
    c: a.c + p.cyan, m: a.m + p.magenta, y: a.y + p.yellow, k: a.k + p.black,
    ec: a.ec + p.epm.cyan, em: a.em + p.epm.magenta, ey: a.ey + p.epm.yellow,
  }), { c: 0, m: 0, y: 0, k: 0, ec: 0, em: 0, ey: 0 });
  const n = xs.length;
  const cyan = s.c / n, magenta = s.m / n, yellow = s.y / n, black = s.k / n;
  const ec = s.ec / n, em = s.em / n, ey = s.ey / n;
  return { cyan, magenta, yellow, black, total: cyan + magenta + yellow + black, epm: { cyan: ec, magenta: em, yellow: ey, total: ec + em + ey } };
};

export function summariseCoverage(results: PageColorResult[] | null): CoverageSummary | null {
  if (!results) return null;
  const pages = results.filter(measured).map(pageCoverage);
  const all = mean(pages);
  if (!all) return null;
  return {
    all,
    color: mean(pages.filter(p => p.isColor)),
    bw: mean(pages.filter(p => !p.isColor)),
    heaviest: pages.reduce<PageCoverage | null>((a, p) => (!a || p.total > a.total ? p : a), null),
    pages,
  };
}
